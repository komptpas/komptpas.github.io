/**
 * Contenu d'une sauvegarde : une suite d'entrées « type (u8) | longueur (u32) | octets ».
 * Un document est découpé en morceaux pour ne jamais charger un gros PDF d'un seul tenant.
 */
import { MAGASINS_PROFIL, type FichierStocke, type MagasinProfil } from '../donnees/base';
import type { Octets } from './chiffrement';
import { ErreurSauvegarde } from './erreurs';
import { concatener, lireU32, TAILLE_BLOC, u32 } from './format';
import type { Valeur } from './migrations';

const TYPE = { manifeste: 1, enregistrement: 2, fichier: 3, morceau: 4 } as const;
const TAILLE_ENTREE_MAX = 256 * 1024 * 1024;

export type MagasinTexte = Exclude<MagasinProfil, 'fichiers'>;
export type Compteurs = Record<MagasinProfil, number>;

export interface Manifeste {
  nomProfil: string;
  profilCreeLe: string;
  versionApplication: string;
  versionDonnees: number;
  compteurs: Compteurs;
}

export interface FichierSauvegarde {
  id: string;
  type: string;
  contenu: Blob;
}

export interface Contenu {
  manifeste: Manifeste;
  enregistrements: { magasin: MagasinTexte; valeur: Valeur }[];
  fichiers: FichierSauvegarde[];
}

export async function* ecrireContenu(
  manifeste: Manifeste,
  enregistrements: Iterable<{ magasin: MagasinTexte; valeur: Valeur }>,
  fichiers: Iterable<FichierStocke>,
): AsyncGenerator<Octets> {
  yield* entreeJson(TYPE.manifeste, manifeste);
  for (const enregistrement of enregistrements) yield* entreeJson(TYPE.enregistrement, enregistrement);
  for (const { id, type, contenu } of fichiers) {
    yield* entreeJson(TYPE.fichier, { id, type, taille: contenu.size });
    for (let position = 0; position < contenu.size; position += TAILLE_BLOC) {
      const morceau = new Uint8Array(await contenu.slice(position, position + TAILLE_BLOC).arrayBuffer());
      yield Uint8Array.of(TYPE.morceau);
      yield u32(morceau.length);
      yield morceau;
    }
  }
}

function* entreeJson(type: number, valeur: unknown): Generator<Octets> {
  const octets = new TextEncoder().encode(JSON.stringify(valeur));
  yield Uint8Array.of(type);
  yield u32(octets.length);
  yield octets;
}

/** Regroupe des morceaux de toute taille en blocs réguliers, en signalant le dernier. */
export async function* enBlocs(source: AsyncIterable<Octets>): AsyncGenerator<{ bloc: Octets; dernier: boolean }> {
  let tampon = new Uint8Array(TAILLE_BLOC);
  let rempli = 0;
  for await (const morceau of source) {
    let position = 0;
    while (position < morceau.length) {
      if (rempli === TAILLE_BLOC) {
        yield { bloc: tampon, dernier: false };
        tampon = new Uint8Array(TAILLE_BLOC);
        rempli = 0;
      }
      const partie = morceau.subarray(position, position + TAILLE_BLOC - rempli);
      tampon.set(partie, rempli);
      rempli += partie.length;
      position += partie.length;
    }
  }
  yield { bloc: tampon.slice(0, rempli), dernier: true };
}

/** Lit et valide tout le contenu. La moindre anomalie refuse la sauvegarde entière. */
export async function lireContenu(blocs: AsyncIterable<Octets>): Promise<Contenu> {
  let manifeste: Manifeste | undefined;
  const enregistrements: Contenu['enregistrements'] = [];
  const fichiers: FichierSauvegarde[] = [];
  let enCours: { id: string; type: string; taille: number; recu: number; morceaux: Blob[] } | undefined;

  const terminerFichier = () => {
    if (!enCours) return;
    exiger(enCours.recu === enCours.taille);
    fichiers.push({ id: enCours.id, type: enCours.type, contenu: new Blob(enCours.morceaux, { type: enCours.type }) });
    enCours = undefined;
  };

  for await (const { type, octets } of lireEntrees(blocs)) {
    if (type === TYPE.morceau) {
      exiger(enCours);
      enCours.recu += octets.length;
      exiger(enCours.recu <= enCours.taille);
      enCours.morceaux.push(new Blob([octets]));
      continue;
    }
    terminerFichier();
    const valeur = lireJson(octets);
    if (type === TYPE.manifeste) {
      exiger(!manifeste && manifesteValide(valeur));
      manifeste = valeur;
    } else if (type === TYPE.enregistrement) {
      exiger(manifeste && estObjet(valeur) && estObjet(valeur.valeur) && idValide(valeur.valeur.id));
      const magasin = valeur.magasin as MagasinTexte;
      exiger(MAGASINS_PROFIL.includes(magasin) && (magasin as string) !== 'fichiers');
      enregistrements.push({ magasin, valeur: valeur.valeur as Valeur });
    } else if (type === TYPE.fichier) {
      exiger(manifeste && estObjet(valeur) && idValide(valeur.id) && typeof valeur.type === 'string');
      exiger(Number.isSafeInteger(valeur.taille) && (valeur.taille as number) >= 0);
      enCours = { id: valeur.id as string, type: valeur.type, taille: valeur.taille as number, recu: 0, morceaux: [] };
    } else {
      exiger(false);
    }
  }
  terminerFichier();
  exiger(manifeste);

  const compteurs = compter(enregistrements, fichiers);
  exiger(MAGASINS_PROFIL.every((magasin) => compteurs[magasin] === (manifeste!.compteurs[magasin] ?? 0)));
  const cles = new Set([
    ...enregistrements.map(({ magasin, valeur }) => `${magasin}/${valeur.id}`),
    ...fichiers.map(({ id }) => `fichiers/${id}`),
  ]);
  exiger(cles.size === enregistrements.length + fichiers.length);
  return { manifeste, enregistrements, fichiers };
}

export function compter(enregistrements: { magasin: MagasinTexte }[], fichiers: unknown[]): Compteurs {
  const compteurs = Object.fromEntries(MAGASINS_PROFIL.map((magasin) => [magasin, 0])) as Compteurs;
  for (const { magasin } of enregistrements) compteurs[magasin]++;
  compteurs.fichiers = fichiers.length;
  return compteurs;
}

async function* lireEntrees(blocs: AsyncIterable<Octets>): AsyncGenerator<{ type: number; octets: Octets }> {
  const iterateur = blocs[Symbol.asyncIterator]();
  let morceaux: Octets[] = [];
  let disponible = 0;

  /** Renvoie exactement `longueur` octets, ou `null` si le flux est terminé avant le premier. */
  const prendre = async (longueur: number): Promise<Octets | null> => {
    while (disponible < longueur) {
      const suite = await iterateur.next();
      if (suite.done) {
        if (disponible === 0) return null;
        throw new ErreurSauvegarde('integrite');
      }
      morceaux.push(suite.value);
      disponible += suite.value.length;
    }
    const tout = morceaux.length === 1 ? morceaux[0]! : concatener(morceaux);
    morceaux = [tout.subarray(longueur)];
    disponible -= longueur;
    return tout.subarray(0, longueur);
  };

  for (;;) {
    const tete = await prendre(5);
    if (!tete) return;
    const type = tete[0]!;
    const longueur = lireU32(tete, 1);
    exiger(longueur > 0 && longueur <= TAILLE_ENTREE_MAX);
    const octets = await prendre(longueur);
    exiger(octets);
    yield { type, octets };
  }
}

function manifesteValide(valeur: unknown): valeur is Manifeste {
  return (
    estObjet(valeur) &&
    typeof valeur.nomProfil === 'string' &&
    typeof valeur.profilCreeLe === 'string' &&
    typeof valeur.versionApplication === 'string' &&
    typeof valeur.versionDonnees === 'number' &&
    estObjet(valeur.compteurs)
  );
}

function lireJson(octets: Octets): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(octets));
  } catch (cause) {
    throw new ErreurSauvegarde('integrite', { cause });
  }
}

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function idValide(id: unknown) {
  return typeof id === 'string' && id.length > 0 && id.length <= 500;
}

function exiger(condition: unknown): asserts condition {
  if (!condition) throw new ErreurSauvegarde('integrite');
}
