export const LONGUEUR_MIN = 8;

export type Robustesse = 'tropCourt' | 'faible' | 'correct';

/** Estimation simple : la longueur compte plus que les caractères spéciaux. */
export function robustesse(motDePasse: string): Robustesse {
  if (motDePasse.length < LONGUEUR_MIN) return 'tropCourt';
  const familles = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((famille) => famille.test(motDePasse)).length;
  const varie = new Set(motDePasse.toLowerCase()).size >= 6;
  return varie && (motDePasse.length >= 14 || (motDePasse.length >= 10 && familles >= 3)) ? 'correct' : 'faible';
}
