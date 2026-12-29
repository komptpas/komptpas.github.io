/**
 * Restauration en trois temps : ouvrir (structure, versions, intégrité), préparer (mot de passe,
 * validation complète en mémoire), puis appliquer après confirmation de l'étudiant.
 * Les données existantes ne sont touchées qu'à la bascule finale, en une seule transaction.
 */
import { MAGASINS_PROFIL, resultat, transaction } from '../donnees/base';
import { nettoyerNom, supprimerProfil, type Profil } from '../donnees/profils';
import { comparerVersions, VERSION_APPLICATION } from '../version';
import { dechiffrerBloc, deriverCle, empreinte, type Octets } from './chiffrement';
import { compter, lireContenu, type Compteurs, type Contenu } from './contenu';
import { ErreurSauvegarde } from './erreurs';
import { photographier } from './export';
import {
  egaux,
  lirePrelude,
  verifierIntegrite,
  VERSION_DONNEES,
  VERSION_FORMAT,
  type PositionBloc,
  type Prelude,
} from './format';
import { migrer } from './migrations';

export interface SauvegardeOuverte {
  fichier: Blob;
  prelude: Prelude;
  blocs: PositionBloc[];
  chiffree: boolean;
}

export interface RestaurationPrete {
  nomProfil: string;
  creeLe: string;
  versionApplication: string;
  compteurs: Compteurs;
  contenu: Contenu;
}

export type Destination = { mode: 'nouveau'; nom: string } | { mode: 'remplacer'; profilId: string };

/** Étapes 2 et 3 : structure, première lecture des versions, puis intégrité. */
export async function ouvrirSauvegarde(fichier: Blob): Promise<SauvegardeOuverte> {
  const prelude = await lirePrelude(fichier);
  verifierVersions(prelude);
  const blocs = await verifierIntegrite(fichier, prelude);
  return { fichier, prelude, blocs, chiffree: prelude.entete.chiffrement !== null };
}

/** Étapes 4 à 8 : mot de passe, authentification, versions, validation et préparation. */
export async function preparerRestauration(
  sauvegarde: SauvegardeOuverte,
  motDePasse?: string,
): Promise<RestaurationPrete> {
  const { entete } = sauvegarde.prelude;
  const contenu = await lireContenu(lireBlocs(sauvegarde, motDePasse));
  const { manifeste } = contenu;
  if (
    manifeste.versionApplication !== entete.versionApplication ||
    manifeste.versionDonnees !== entete.versionDonnees
  ) {
    throw new ErreurSauvegarde('integrite');
  }
  verifierVersions(sauvegarde.prelude);
  try {
    contenu.enregistrements = contenu.enregistrements.map(({ magasin, valeur }) => ({
      magasin,
      valeur: migrer(magasin, valeur, entete.versionDonnees),
    }));
  } catch (cause) {
    throw new ErreurSauvegarde('integrite', { cause });
  }
  return {
    nomProfil: nettoyerNom(manifeste.nomProfil) || 'Profil restauré',
    creeLe: entete.creeLe,
    versionApplication: entete.versionApplication,
    compteurs: compter(contenu.enregistrements, contenu.fichiers),
    contenu,
  };
}

/** Étapes 10 et 11 : écriture dans un profil invisible, vérification, bascule, contrôle final. */
export async function appliquerRestauration(prete: RestaurationPrete, destination: Destination): Promise<Profil> {
  await verifierEspace(prete);
  const nouveau: Profil = {
    id: crypto.randomUUID(),
    nom: destination.mode === 'nouveau' ? nettoyerNom(destination.nom) || prete.nomProfil : prete.nomProfil,
    etat: 'preparation',
    creeLe: prete.contenu.manifeste.profilCreeLe,
  };
  let bascule = false;
  try {
    await ecrirePreparation(nouveau, prete.contenu);
    await verifierEcriture(nouveau.id, prete.contenu);
    await basculer(nouveau.id, destination.mode === 'remplacer' ? destination.profilId : undefined);
    bascule = true;
    await verifierEcriture(nouveau.id, prete.contenu);
  } catch (cause) {
    if (bascule && destination.mode === 'remplacer') await retablir(destination.profilId, nouveau.id);
    // Si ce nettoyage échoue aussi, le prochain démarrage du site s'en charge.
    await supprimerProfil(nouveau.id).catch(() => {});
    throw new ErreurSauvegarde(estManqueEspace(cause) ? 'espace' : 'ecriture', { cause });
  }
  // L'ancien profil n'est effacé qu'une fois le nouveau vérifié.
  if (destination.mode === 'remplacer') await supprimerProfil(destination.profilId).catch(() => {});
  return { ...nouveau, etat: 'actif' };
}

export interface Ecarts {
  /** Essais et notes du profil qui n'existent pas dans la sauvegarde. */
  absents: number;
  /** Essais et notes modifiés dans le profil depuis la sauvegarde. */
  plusRecents: number;
  documentsAbsents: number;
}

/** Ce que l'étudiant perdrait en remplaçant ce profil par la sauvegarde. Lecture seule : rien n'est fusionné. */
export async function comparerAuProfil(prete: RestaurationPrete, profilId: string): Promise<Ecarts> {
  const actuel = await photographier(profilId);
  const sauves = new Map(prete.contenu.enregistrements.map(({ magasin, valeur }) => [`${magasin}/${valeur.id}`, valeur]));
  const travaux = actuel.enregistrements.filter(({ magasin }) => magasin === 'tentatives' || magasin === 'notes');
  const absent = ({ magasin, valeur }: (typeof actuel.enregistrements)[number]) => !sauves.has(`${magasin}/${valeur.id}`);
  const date = (valeur: object | undefined) => (['modifieeLe', 'modifieLe'] as const).map((c) => (valeur as Record<string, unknown>)?.[c]).find((d) => typeof d === 'string') as string | undefined;
  return {
    absents: travaux.filter(absent).length,
    plusRecents: travaux.filter((t) => !absent(t) && (date(t.valeur) ?? '') > (date(sauves.get(`${t.magasin}/${t.valeur.id}`)) ?? '')).length,
    documentsAbsents: actuel.enregistrements.filter((e) => (e.magasin === 'documents' || e.magasin === 'contenus') && absent(e)).length,
  };
}

function verifierVersions({ entete }: Prelude) {
  if (
    entete.versionFormat > VERSION_FORMAT ||
    entete.versionDonnees > VERSION_DONNEES ||
    comparerVersions(entete.versionApplication, VERSION_APPLICATION) > 0
  ) {
    throw new ErreurSauvegarde('versionRecente');
  }
}

async function* lireBlocs({ fichier, prelude, blocs }: SauvegardeOuverte, motDePasse?: string): AsyncGenerator<Octets> {
  const { chiffrement } = prelude.entete;
  const cle = chiffrement && (await deriverCle(motDePasse ?? '', chiffrement));
  for (const [index, { debut, fin }] of blocs.entries()) {
    const octets = new Uint8Array(await fichier.slice(debut, fin).arrayBuffer());
    if (!cle || !chiffrement) {
      yield octets;
      continue;
    }
    let clair: Octets;
    try {
      clair = await dechiffrerBloc(cle, chiffrement, prelude.empreinteEntete, index, index === blocs.length - 1, octets);
    } catch (cause) {
      throw new ErreurSauvegarde('authentification', { cause });
    }
    yield clair;
  }
}

export async function ecrirePreparation(profil: Profil, { enregistrements, fichiers }: Contenu) {
  await transaction(['profils'], 'readwrite', (tx) => {
    tx.objectStore('profils').add(profil);
  });
  await transaction(MAGASINS_PROFIL, 'readwrite', (tx) => {
    for (const { magasin, valeur } of enregistrements) {
      tx.objectStore(magasin).add({ ...valeur, profilId: profil.id });
    }
  });
  // Une transaction par document : une grosse bibliothèque ne bloque pas le navigateur.
  for (const fichier of fichiers) {
    await transaction(['fichiers'], 'readwrite', (tx) => {
      tx.objectStore('fichiers').add({ ...fichier, profilId: profil.id });
    });
  }
}

/** Relit ce qui a été écrit et le compare à la sauvegarde, documents compris. */
async function verifierEcriture(profilId: string, contenu: Contenu) {
  const ecrit = await photographier(profilId);
  const attendus = new Map(
    contenu.enregistrements.map(({ magasin, valeur }) => [`${magasin}/${valeur.id}`, texteStable(valeur)]),
  );
  const identiques =
    ecrit.enregistrements.length === attendus.size &&
    ecrit.fichiers.length === contenu.fichiers.length &&
    ecrit.enregistrements.every(({ magasin, valeur }) => attendus.get(`${magasin}/${valeur.id}`) === texteStable(valeur));
  if (!identiques) throw new Error('Les données restaurées diffèrent de la sauvegarde.');
  const parId = new Map(ecrit.fichiers.map((fichier) => [fichier.id, fichier]));
  for (const { id, contenu: attendu } of contenu.fichiers) {
    const fichier = parId.get(id);
    if (!fichier || !(await memeContenu(fichier.contenu, attendu))) throw new Error('Un document restauré diffère.');
  }
}

async function memeContenu(a: Blob, b: Blob) {
  if (a.size !== b.size) return false;
  const pas = 8 * 1024 * 1024;
  for (let position = 0; position < a.size; position += pas) {
    const [x, y] = await Promise.all(
      [a, b].map(async (blob) => empreinte(new Uint8Array(await blob.slice(position, position + pas).arrayBuffer()))),
    );
    if (!egaux(x!, y!)) return false;
  }
  return true;
}

/** Rend le nouveau profil visible et masque l'ancien, en une seule opération. */
export function basculer(nouveauId: string, ancienId?: string) {
  return transaction(['profils'], 'readwrite', async (tx) => {
    const profils = tx.objectStore('profils');
    if (ancienId !== undefined) {
      const ancien = (await resultat(profils.get(ancienId))) as Profil | undefined;
      if (ancien?.etat !== 'actif') throw new Error("Le profil à remplacer n'existe plus.");
      profils.put({ ...ancien, etat: 'remplace' });
    }
    const nouveau = (await resultat(profils.get(nouveauId))) as Profil;
    profils.put({ ...nouveau, etat: 'actif' });
  });
}

function retablir(ancienId: string, nouveauId: string) {
  return transaction(['profils'], 'readwrite', async (tx) => {
    const profils = tx.objectStore('profils');
    const ancien = (await resultat(profils.get(ancienId))) as Profil;
    const nouveau = (await resultat(profils.get(nouveauId))) as Profil;
    profils.put({ ...ancien, etat: 'actif' });
    profils.put({ ...nouveau, etat: 'preparation' });
  });
}

/** Les données actuelles et restaurées coexistent un moment : il faut de la place pour les deux. */
async function verifierEspace({ contenu }: RestaurationPrete) {
  const { quota, usage } = (await globalThis.navigator?.storage?.estimate?.().catch(() => undefined)) ?? {};
  if (quota === undefined || usage === undefined) return;
  const texte = contenu.enregistrements.reduce((somme, { valeur }) => somme + JSON.stringify(valeur).length * 2, 0);
  const documents = contenu.fichiers.reduce((somme, fichier) => somme + fichier.contenu.size, 0);
  if ((texte + documents) * 1.2 > quota - usage) throw new ErreurSauvegarde('espace');
}

function estManqueEspace(erreur: unknown) {
  return erreur instanceof DOMException && erreur.name === 'QuotaExceededError';
}

/** JSON aux clés triées, pour comparer deux objets sans dépendre de l'ordre des champs. */
function texteStable(valeur: unknown): string {
  return JSON.stringify(valeur, (_cle, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}
