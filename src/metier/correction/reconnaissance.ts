/** Relie ce que l'étudiant a écrit aux comptes et rubriques de l'exercice, en acceptant les formulations équivalentes. */
import type { CleRubrique, CompteUtilise } from '../exercices/types';
import { normaliser } from '../recherche';
import { NUMEROS_OFFICIELS } from './numerosOfficiels';

const MOTS_VIDES = new Set(['de', 'des', 'du', 'la', 'le', 'les', 'l', 'd', 'a', 'au', 'aux', 'et', 'en', 'un', 'une', 'sur', 'pour', 'compte', 'comptes', 'n']);
const racines = (texte: string) =>
  normaliser(texte)
    .split(' ')
    .filter((mot) => mot && !MOTS_VIDES.has(mot))
    .map((mot) => mot.slice(0, 5));

/** De 0 (rien en commun) à 1 (même intitulé). */
export function ressemblance(texte: string, noms: string[]): number {
  const mots = racines(texte);
  if (mots.length === 0) return 0;
  let meilleure = 0;
  for (const nom of noms) {
    const cible = racines(nom);
    const communs = mots.filter((mot) => cible.includes(mot)).length;
    meilleure = Math.max(meilleure, (2 * communs) / (mots.length + cible.length));
  }
  return meilleure;
}
export const nomsDe = (compte: { intitule: string; alias: string[] }) => [compte.intitule, ...compte.alias];

/** Chaque numéro publié, avec l'entrée qui porte son intitulé : 701 et 704 viennent tous deux de « 700-707 ». */
const ENTREES = new Map(
  NUMEROS_OFFICIELS.split(' ').flatMap((entree): [string, string][] => {
    const [debut, fin = debut] = entree.split('-') as [string, string?];
    return Array.from({ length: Number(fin) - Number(debut) + 1 }, (_, i) => [String(Number(debut) + i), entree]);
  }),
);
/** Entrée du PCMN dont dépend un numéro : 4001 dépend de 400. */
function entreeDe(numero: string): string {
  for (let n = numero.length; n > 1; n--) {
    const entree = ENTREES.get(numero.slice(0, n));
    if (entree) return entree;
  }
  return '';
}
/** Compte qui se retire d'un actif (2409, 349, 409) : il ne se confond jamais avec cet actif. */
const seRetire = (numero: string) => /^([23]\d+9|409|419|5[1-3]\d?9)/.test(numero);

/**
 * 4001 est accepté pour 400 ; 40 l'est aussi, car il désigne le même groupe. Quand la liste contient un compte
 * précis et son groupe (« 620, 62 »), un autre compte du groupe est refusé si le PCMN lui donne un autre sens (621).
 */
export const numeroCompatible = (saisi: string, attendus: string[], intitule = '') =>
  attendus.some((numero) => {
    if (saisi === numero) return true;
    if (saisi.length < 2) return false;
    // « 24 Amortissements actés » : le groupe seul suffit si le nom dit bien qu'il s'agit du compte de correction.
    if (seRetire(numero) && numero.startsWith(saisi)) return /amort|reduction/.test(normaliser(intitule));
    if (seRetire(saisi) !== seRetire(numero)) return false;
    if (numero.startsWith(saisi)) return true;
    if (!saisi.startsWith(numero)) return false;
    const precis = attendus.filter((n) => n !== numero && n.startsWith(numero));
    if (precis.length === 0) return true;
    const entree = entreeDe(saisi);
    return entree.length <= numero.length || precis.some((n) => entreeDe(n) === entree);
  });

export function reconnaitreCompte(numero: string, intitule: string, comptes: CompteUtilise[]): CompteUtilise | undefined {
  const chiffres = numero.replace(/\D/g, '');
  const candidats = chiffres ? comptes.filter((c) => numeroCompatible(chiffres, c.numeros, intitule)) : comptes;
  const classes = candidats
    .map((compte) => ({
      compte,
      score: ressemblance(intitule, nomsDe(compte)),
      precision: Math.max(0, ...compte.numeros.filter((n) => chiffres && chiffres.startsWith(n)).map((n) => n.length)),
    }))
    .sort((a, b) => b.score - a.score || b.precision - a.precision);
  const premier = classes[0];
  if (!premier) return undefined;
  if (chiffres) return premier.compte;
  // Sans numéro, le nom exact d'un compte l'emporte sur l'autre nom d'un compte voisin.
  const exacts = comptes.filter((c) => normaliser(c.intitule) === normaliser(intitule));
  if (exacts.length === 1) return exacts[0];
  return premier.score >= 0.5 && premier.score > (classes[1]?.score ?? 0) ? premier.compte : undefined;
}

const TITRES: [CleRubrique[], RegExp][] = [
  [['immobilises'], /immobilis/],
  [['circulants'], /circulant|^stocks?$|creances|valeurs disponibles|placements/],
  [['long'], /(plus d(e)? (un|1) an|long terme)/],
  [['court'], /((un|1) an au plus|court terme|dettes commerciales|dettes fiscales|dettes salariales|dettes sociales)/],
  [['propres'], /(capitaux|fonds|capital) propres?|^capital$/],
  [['long', 'court'], /dettes|capitaux etrangers/],
];
/** Rubriques désignées par un titre écrit par l'étudiant ; `null` si le titre n'est pas reconnu. */
export function rubriquesDuTitre(titre: string): CleRubrique[] | null {
  const texte = normaliser(titre).replace(/^capitaux etrangers dettes /, 'dettes ');
  if (/>\s*1\s*an/.test(titre)) return ['long'];
  if (/[<≤]\s*1\s*an/.test(titre)) return ['court'];
  return TITRES.find(([, motif]) => motif.test(texte))?.[0] ?? null;
}
