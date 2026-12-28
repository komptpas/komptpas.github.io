/** Texte comparable : sans accents, majuscules, ligatures ni ponctuation superflue. */
export function normaliser(texte: string) {
  return texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
