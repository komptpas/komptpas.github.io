/**
 * Chiffrement des sauvegardes avec les fonctions du navigateur (Web Crypto) :
 * clé dérivée par PBKDF2-SHA-256, chiffrement authentifié AES-256-GCM.
 */

export type Octets = Uint8Array<ArrayBuffer>;

export interface ParametresChiffrement {
  algorithme: 'AES-256-GCM';
  derivation: 'PBKDF2-SHA-256';
  iterations: number;
  /** 16 octets aléatoires, en base 64. */
  sel: string;
  /** 8 octets aléatoires, en base 64 ; complétés par le numéro du bloc pour former le nonce. */
  prefixeNonce: string;
}

export const ITERATIONS = 600_000;
const ITERATIONS_MIN = 100_000;
/** Borne haute : un fichier piégé ne doit pas pouvoir bloquer le navigateur. */
const ITERATIONS_MAX = 5_000_000;

export function nouveauxParametres(): ParametresChiffrement {
  return {
    algorithme: 'AES-256-GCM',
    derivation: 'PBKDF2-SHA-256',
    iterations: ITERATIONS,
    sel: versBase64(crypto.getRandomValues(new Uint8Array(16))),
    prefixeNonce: versBase64(crypto.getRandomValues(new Uint8Array(8))),
  };
}

export function parametresValides(p: unknown): p is ParametresChiffrement {
  if (typeof p !== 'object' || p === null) return false;
  const { algorithme, derivation, iterations, sel, prefixeNonce } = p as Record<string, unknown>;
  return (
    algorithme === 'AES-256-GCM' &&
    derivation === 'PBKDF2-SHA-256' &&
    Number.isInteger(iterations) &&
    (iterations as number) >= ITERATIONS_MIN &&
    (iterations as number) <= ITERATIONS_MAX &&
    longueurBase64(sel) === 16 &&
    longueurBase64(prefixeNonce) === 8
  );
}

export async function deriverCle(motDePasse: string, parametres: ParametresChiffrement): Promise<CryptoKey> {
  // La normalisation évite qu'un même « é » saisi sur un autre clavier donne une autre clé.
  const secret = new TextEncoder().encode(motDePasse.normalize('NFC'));
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: depuisBase64(parametres.sel), iterations: parametres.iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Le numéro du bloc, sa position finale et l'empreinte de l'en-tête sont authentifiés :
 * un bloc déplacé, supprimé ou repris d'un autre fichier est refusé.
 */
function parametresBloc(p: ParametresChiffrement, empreinteEntete: Octets, index: number, dernier: boolean) {
  const iv = new Uint8Array(12);
  iv.set(depuisBase64(p.prefixeNonce));
  new DataView(iv.buffer).setUint32(8, index);
  const additionalData = new Uint8Array(empreinteEntete.length + 5);
  additionalData.set(empreinteEntete);
  new DataView(additionalData.buffer).setUint32(empreinteEntete.length, index);
  additionalData[empreinteEntete.length + 4] = dernier ? 1 : 0;
  return { name: 'AES-GCM', iv, additionalData };
}

export async function chiffrerBloc(
  cle: CryptoKey,
  p: ParametresChiffrement,
  empreinteEntete: Octets,
  index: number,
  dernier: boolean,
  clair: Octets,
): Promise<Octets> {
  return new Uint8Array(await crypto.subtle.encrypt(parametresBloc(p, empreinteEntete, index, dernier), cle, clair));
}

export async function dechiffrerBloc(
  cle: CryptoKey,
  p: ParametresChiffrement,
  empreinteEntete: Octets,
  index: number,
  dernier: boolean,
  chiffre: Octets,
): Promise<Octets> {
  return new Uint8Array(await crypto.subtle.decrypt(parametresBloc(p, empreinteEntete, index, dernier), cle, chiffre));
}

export async function empreinte(octets: Octets): Promise<Octets> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', octets));
}

function versBase64(octets: Octets) {
  return btoa(String.fromCharCode(...octets));
}

function depuisBase64(texte: string): Octets {
  return Uint8Array.from(atob(texte), (caractere) => caractere.charCodeAt(0));
}

function longueurBase64(texte: unknown) {
  if (typeof texte !== 'string') return -1;
  try {
    return depuisBase64(texte).length;
  } catch {
    return -1;
  }
}
