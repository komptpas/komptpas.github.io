/** Relie ce que l'étudiant a écrit aux comptes et rubriques de l'exercice, en acceptant les formulations équivalentes. */
import type { CleRubrique, CompteUtilise } from '../exercices/types';
import { normaliser } from '../recherche';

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

/** 4001 est accepté pour 400 ; 40 l'est aussi, car il désigne le même groupe. */
export const numeroCompatible = (saisi: string, attendus: string[]) =>
  saisi.length >= 2 && attendus.some((numero) => saisi.startsWith(numero) || numero.startsWith(saisi));

export function reconnaitreCompte(numero: string, intitule: string, comptes: CompteUtilise[]): CompteUtilise | undefined {
  const chiffres = numero.replace(/\D/g, '');
  const candidats = chiffres ? comptes.filter((c) => numeroCompatible(chiffres, c.numeros)) : comptes;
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
