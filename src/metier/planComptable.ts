/** Plan comptable minimum normalisé (PCMN) belge : lecture et recherche. Ne propose jamais de compte à utiliser. */
import { normaliser } from './recherche';

export interface Compte {
  /** Numéro tel que publié : « 400 », « 164 à 165 » ou « ...0 » pour une subdivision. */
  numero: string;
  /** Vide quand le texte publié ne donne pas d'intitulé. */
  intitule: string;
  notes?: number[];
  parent?: string;
}

export interface PlanComptable {
  titre: string;
  base: string;
  editeur: string;
  url: string;
  coordonneLe: string;
  verifieLe: string;
  notes: Record<string, string>;
  comptes: Compte[];
}

let chargement: Promise<PlanComptable> | undefined;

/** Chargé à la demande : le plan complet n'alourdit pas l'ouverture du site. */
export function chargerPlanComptable(): Promise<PlanComptable> {
  chargement ??= import('../contenus/pcmn.json').then((module) => module.default as PlanComptable);
  return chargement;
}

export const classeDe = (compte: Compte): string =>
  compte.numero.startsWith('...') ? compte.parent![0]! : compte.numero[0]!;

/** Un numéro correspond s'il commence par la recherche, ou si la recherche tombe dans une plage « 164 à 165 ». */
function numeroCorrespond(numero: string, recherche: string) {
  const [debut = '', , fin] = numero.split(' ');
  if (debut.startsWith(recherche)) return true;
  return fin !== undefined && recherche.length === debut.length && recherche >= debut && recherche <= fin;
}

export function chercherComptes(comptes: Compte[], recherche: string): Compte[] {
  const texte = normaliser(recherche);
  if (!texte) return comptes;
  if (/^\d+$/.test(texte)) return comptes.filter((compte) => numeroCorrespond(compte.numero, texte));
  const mots = texte.split(' ');
  return comptes.filter((compte) => {
    const cible = normaliser(`${compte.numero} ${compte.intitule}`);
    return mots.every((mot) => cible.includes(mot));
  });
}

/** Compte publié le plus précis dont dépend un numéro absent du plan minimum (4001 dépend de 400). */
export function compteDeRattachement(comptes: Compte[], numero: string): Compte | undefined {
  if (!/^\d+$/.test(numero)) return undefined;
  for (let n = numero.length - 1; n > 0; n--) {
    const debut = numero.slice(0, n);
    const trouve = comptes.find((compte) => {
      const [premier = '', , dernier = premier] = compte.numero.split(' ');
      return debut.length === premier.length && debut >= premier && debut <= dernier;
    });
    if (trouve) return trouve;
  }
  return undefined;
}

/** Comptes dont dépend un compte, du plus général au plus proche. */
export function ancetres(comptes: Compte[], compte: Compte): Compte[] {
  const liste: Compte[] = [];
  let courant = compte;
  while (courant.parent) {
    const parent = comptes.find((candidat) => candidat.numero === courant.parent);
    if (!parent) break;
    liste.unshift(parent);
    courant = parent;
  }
  return liste;
}
