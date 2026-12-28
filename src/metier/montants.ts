/** Lecture et écriture des montants saisis à la belge. Tous les calculs se font en centimes entiers. */

/** `null` si la case est vide, `NaN` si le texte n'est pas un montant. */
export function lireMontant(saisie: string): number | null {
  const texte = saisie.replace(/[\s\u00a0\u202f€]/g, '').replace(/^\+/, '');
  if (texte === '' || texte === '-' || texte === '–') return null;
  let nombre = texte.replace('−', '-');
  if (nombre.includes(',')) nombre = nombre.replace(/\./g, '').replace(',', '.');
  // « 1.500 » : un point suivi de trois chiffres sépare les milliers.
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(nombre)) nombre = nombre.replace(/\./g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(nombre)) return NaN;
  return Math.round(Number(nombre) * 100);
}

/** Montant valide, ou zéro. */
export function valeur(saisie: string): number {
  const montant = lireMontant(saisie);
  return montant === null || Number.isNaN(montant) ? 0 : montant;
}

export function ecrireMontant(centimes: number): string {
  const [entier, decimales] = (Math.abs(centimes) / 100).toFixed(2).split('.') as [string, string];
  return `${centimes < 0 ? '-' : ''}${entier.replace(/\B(?=(\d{3})+$)/g, ' ')},${decimales}`;
}

export const euros = (centimes: number) => `${ecrireMontant(centimes)} €`;
