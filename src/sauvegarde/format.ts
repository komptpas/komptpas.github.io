/**
 * Format du fichier « .komptpas ».
 *
 *   Prélude (identique dans toutes les versions du format)
 *     "KOMPTPAS" | longueur en-tête (u32) | en-tête JSON | SHA-256 de l'en-tête
 *   Blocs, répétés
 *     longueur (u32, > 0) | SHA-256 du contenu | contenu, chiffré ou non
 *   Fin
 *     0 (u32) | nombre de blocs (u32) | SHA-256 de toutes les empreintes précédentes
 *
 * Les empreintes détectent une corruption accidentelle sans mot de passe. Elles ne prouvent
 * pas l'authenticité du fichier : c'est le rôle du chiffrement authentifié.
 */
import { empreinte, parametresValides, type Octets, type ParametresChiffrement } from './chiffrement';
import { ErreurSauvegarde } from './erreurs';
import { versionValide } from '../version';

/** Version de la structure du fichier, indépendante de la version du site. */
export const VERSION_FORMAT = 1;
/** Version du contenu : forme des enregistrements. Voir migrations.ts. */
export const VERSION_DONNEES = 1;

export const TAILLE_BLOC = 1024 * 1024;
const TAILLE_BLOC_MAX = 8 * TAILLE_BLOC;
const TAILLE_ENTETE_MAX = 64 * 1024;
const MAGIE = new TextEncoder().encode('KOMPTPAS');

/** Lisible sans mot de passe : ne doit contenir aucune donnée personnelle. */
export interface Entete {
  format: 'komptpas-sauvegarde';
  versionFormat: number;
  versionDonnees: number;
  versionApplication: string;
  creeLe: string;
  chiffrement: ParametresChiffrement | null;
}

export interface Prelude {
  entete: Entete;
  empreinteEntete: Octets;
  debutBlocs: number;
}

export interface PositionBloc {
  debut: number;
  fin: number;
}

export async function ecrirePrelude(entete: Entete) {
  const json = new TextEncoder().encode(JSON.stringify(entete));
  const empreinteEntete = await empreinte(json);
  return { morceaux: [MAGIE, u32(json.length), json, empreinteEntete] as Octets[], empreinteEntete };
}

export function ecrireEnteteBloc(longueur: number, empreinteBloc: Octets): Octets[] {
  return [u32(longueur), empreinteBloc];
}

export async function ecrireFin(empreinteEntete: Octets, empreintesBlocs: Octets[]): Promise<Octets[]> {
  return [u32(0), u32(empreintesBlocs.length), await empreinte(concatener([empreinteEntete, ...empreintesBlocs]))];
}

/** Lit l'en-tête. Fonctionne aussi avec un fichier créé par une version plus récente du format. */
export async function lirePrelude(fichier: Blob): Promise<Prelude> {
  const debut = await lireOctets(fichier, 0, 12);
  if (!egaux(debut.subarray(0, 8), MAGIE)) throw new ErreurSauvegarde('integrite');
  const longueur = lireU32(debut, 8);
  if (longueur === 0 || longueur > TAILLE_ENTETE_MAX) throw new ErreurSauvegarde('integrite');
  const json = await lireOctets(fichier, 12, longueur);
  const attendue = await lireOctets(fichier, 12 + longueur, 32);
  const empreinteEntete = await empreinte(json);
  if (!egaux(empreinteEntete, attendue)) throw new ErreurSauvegarde('integrite');
  let entete: Entete;
  try {
    entete = JSON.parse(new TextDecoder().decode(json)) as Entete;
  } catch (cause) {
    throw new ErreurSauvegarde('integrite', { cause });
  }
  if (
    entete?.format !== 'komptpas-sauvegarde' ||
    !entierPositif(entete.versionFormat) ||
    !entierPositif(entete.versionDonnees) ||
    !versionValide(entete.versionApplication)
  ) {
    throw new ErreurSauvegarde('integrite');
  }
  return { entete, empreinteEntete, debutBlocs: 12 + longueur + 32 };
}

/** Contrôle tout le fichier bloc par bloc et renvoie la position des blocs. */
export async function verifierIntegrite(fichier: Blob, prelude: Prelude): Promise<PositionBloc[]> {
  const { entete, empreinteEntete } = prelude;
  if (Number.isNaN(Date.parse(entete.creeLe))) throw new ErreurSauvegarde('integrite');
  if (entete.chiffrement !== null && !parametresValides(entete.chiffrement)) throw new ErreurSauvegarde('integrite');

  const blocs: PositionBloc[] = [];
  const empreintes: Octets[] = [];
  let position = prelude.debutBlocs;
  for (;;) {
    const longueur = lireU32(await lireOctets(fichier, position, 4), 0);
    position += 4;
    if (longueur === 0) break;
    if (longueur > TAILLE_BLOC_MAX) throw new ErreurSauvegarde('integrite');
    const attendue = await lireOctets(fichier, position, 32);
    const contenu = await lireOctets(fichier, position + 32, longueur);
    if (!egaux(await empreinte(contenu), attendue)) throw new ErreurSauvegarde('integrite');
    blocs.push({ debut: position + 32, fin: position + 32 + longueur });
    empreintes.push(attendue);
    position += 32 + longueur;
  }
  const fin = await lireOctets(fichier, position, 36);
  const globale = await empreinte(concatener([empreinteEntete, ...empreintes]));
  if (
    blocs.length === 0 ||
    lireU32(fin, 0) !== blocs.length ||
    !egaux(fin.subarray(4), globale) ||
    fichier.size !== position + 36
  ) {
    throw new ErreurSauvegarde('integrite');
  }
  return blocs;
}

async function lireOctets(fichier: Blob, debut: number, longueur: number): Promise<Octets> {
  if (debut + longueur > fichier.size) throw new ErreurSauvegarde('integrite');
  return new Uint8Array(await fichier.slice(debut, debut + longueur).arrayBuffer());
}

export function concatener(morceaux: readonly Octets[]): Octets {
  const total = new Uint8Array(morceaux.reduce((somme, morceau) => somme + morceau.length, 0));
  let position = 0;
  for (const morceau of morceaux) {
    total.set(morceau, position);
    position += morceau.length;
  }
  return total;
}

export function u32(valeur: number): Octets {
  const octets = new Uint8Array(4);
  new DataView(octets.buffer).setUint32(0, valeur);
  return octets;
}

export function lireU32(octets: Octets, position: number) {
  return new DataView(octets.buffer, octets.byteOffset).getUint32(position);
}

export function egaux(a: Octets, b: Octets) {
  return a.length === b.length && a.every((octet, index) => octet === b[index]);
}

function entierPositif(valeur: unknown) {
  return Number.isInteger(valeur) && (valeur as number) > 0;
}
