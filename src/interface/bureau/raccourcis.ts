/** Raccourcis du bureau : une seule liste, utilisée par le clavier et par l'aide. */

export type ActionLettre =
  | 'selection'
  | 'main'
  | 'stylo'
  | 'surligneur'
  | 'gomme'
  | 'trait'
  | 'fleche'
  | 'rectangle'
  | 'ellipse'
  | 'texte'
  | 'compteT'
  | 'fiche'
  | 'journal'
  | 'bilanSimple'
  | 'calculatrice'
  | 'nouvelleFeuille'
  | 'outils'
  | 'enonce'
  | 'aide';

/** Une lettre seule, uniquement quand on n'écrit pas dans une case. */
export const LETTRES: Record<string, [ActionLettre, string]> = {
  v: ['selection', 'Sélectionner et déplacer'],
  h: ['main', 'Déplacer la vue avec la main'],
  p: ['stylo', 'Stylo'],
  m: ['surligneur', 'Surligneur'],
  g: ['gomme', 'Gomme'],
  l: ['trait', 'Trait'],
  f: ['fleche', 'Flèche'],
  r: ['rectangle', 'Rectangle'],
  e: ['ellipse', 'Ellipse'],
  x: ['texte', 'Zone de texte'],
  t: ['compteT', 'Compte en T'],
  c: ['fiche', 'Fiche de compte'],
  j: ['journal', 'Livre-journal'],
  b: ['bilanSimple', 'Bilan simple'],
  k: ['calculatrice', 'Calculatrice'],
  n: ['nouvelleFeuille', 'Ajouter une feuille'],
  o: ['outils', 'Ouvrir ou fermer les outils'],
  i: ['enonce', "Afficher ou cacher l'énoncé"],
  '?': ['aide', 'Afficher les raccourcis'],
};

export function raccourcisGeneraux(mac: boolean): [string, string][] {
  const ctrl = mac ? 'Cmd' : 'Ctrl';
  return [
    [`${ctrl} + Z`, 'Annuler'],
    [mac ? 'Cmd + Maj + Z' : 'Ctrl + Y', 'Rétablir'],
    [`${ctrl} + C`, 'Copier la sélection'],
    [`${ctrl} + X`, 'Couper la sélection'],
    [`${ctrl} + V`, 'Coller'],
    [`${ctrl} + A`, 'Tout sélectionner sur la feuille'],
    [`${ctrl} + S`, 'Enregistrer tout de suite'],
    [`${ctrl} + P`, 'Imprimer ou enregistrer en PDF'],
    [mac ? 'Retour arrière (⌫)' : 'Suppr', 'Supprimer la sélection'],
    ['Échap', "Poser l'outil ou quitter la sélection"],
    ['+ et −', 'Zoom'],
    ['Flèches', 'Déplacer la sélection (Maj : pas à pas)'],
    [mac ? 'Cmd + K ou fn + F2' : 'Ctrl + K ou F2', 'Calculatrice, même pendant la saisie'],
    [mac ? 'fn + Option + ↑ ou ↓' : 'Alt + Page préc. ou suiv.', 'Changer de feuille'],
  ];
}
