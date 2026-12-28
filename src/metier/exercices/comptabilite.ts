/** Moteur comptable : déduit de la résolution les mouvements, les soldes et le bilan attendus. */
import type { CleRubrique, CompteUtilise, Resolution, Sens } from './types';

export const RUBRIQUES: Record<CleRubrique, { intitule: string; cote: 'actif' | 'passif' }> = {
  immobilises: { intitule: 'Actifs immobilisés', cote: 'actif' },
  circulants: { intitule: 'Actifs circulants', cote: 'actif' },
  propres: { intitule: 'Capitaux propres', cote: 'passif' },
  long: { intitule: "Dettes à plus d'un an", cote: 'passif' },
  court: { intitule: 'Dettes à un an au plus', cote: 'passif' },
};
export const CLES_RUBRIQUES = Object.keys(RUBRIQUES) as CleRubrique[];

export interface Mouvement {
  cle: string;
  sens: Sens;
  montant: number;
  /** « ouverture » ou identifiant de l'opération. */
  operation: string;
  numero: string;
}

export interface PosteBilan {
  cle: string;
  intitule: string;
  rubrique: CleRubrique;
  montant: number;
}

export const CLE_RESULTAT = 'resultat';

export function compteDe(resolution: Resolution, cle: string): CompteUtilise {
  const compte = resolution.comptes.find((c) => c.cle === cle);
  if (!compte) throw new Error(`Compte inconnu : ${cle}`);
  return compte;
}

/** Côté où un compte augmente. */
export function sensNormal(compte: CompteUtilise): Sens {
  if (compte.nature !== 'bilan') return compte.nature === 'charge' ? 'D' : 'C';
  return RUBRIQUES[compte.rubrique!].cote === 'actif' ? 'D' : 'C';
}

export function mouvements(resolution: Resolution): Mouvement[] {
  return [
    ...resolution.ouverture.map(({ cle, montant }) => ({
      cle,
      montant,
      sens: sensNormal(compteDe(resolution, cle)),
      operation: 'ouverture',
      numero: '0',
    })),
    ...resolution.operations.flatMap((operation) =>
      operation.lignes.map((ligne) => ({ ...ligne, operation: operation.id, numero: operation.numero })),
    ),
  ];
}

/** Solde positif : débiteur. Solde négatif : créditeur. */
export function solde(liste: { sens: Sens; montant: number }[]) {
  return liste.reduce((total, { sens, montant }) => total + (sens === 'D' ? montant : -montant), 0);
}

export function soldes(resolution: Resolution): Map<string, number> {
  const parCompte = new Map<string, Mouvement[]>();
  for (const mouvement of mouvements(resolution)) {
    parCompte.set(mouvement.cle, [...(parCompte.get(mouvement.cle) ?? []), mouvement]);
  }
  return new Map([...parCompte].map(([cle, liste]) => [cle, solde(liste)]));
}

/** Produits moins charges. */
export function resultat(resolution: Resolution): number {
  let total = 0;
  for (const [cle, montant] of soldes(resolution)) if (compteDe(resolution, cle).nature !== 'bilan') total -= montant;
  return total;
}

export function postesBilan(resolution: Resolution): PosteBilan[] {
  const postes: PosteBilan[] = [];
  for (const [cle, montant] of soldes(resolution)) {
    const compte = compteDe(resolution, cle);
    if (compte.nature !== 'bilan' || montant === 0) continue;
    const signe = sensNormal(compte) === 'D' ? 1 : -1;
    postes.push({ cle, intitule: compte.intitule, rubrique: compte.rubrique!, montant: montant * signe });
  }
  const benefice = resultat(resolution);
  if (benefice !== 0) postes.push({ cle: CLE_RESULTAT, intitule: "Résultat de l'exercice", rubrique: 'propres', montant: benefice });
  return postes.sort((a, b) => CLES_RUBRIQUES.indexOf(a.rubrique) - CLES_RUBRIQUES.indexOf(b.rubrique));
}

export function totalBilan(resolution: Resolution, cote: 'actif' | 'passif') {
  return postesBilan(resolution).reduce((total, p) => (RUBRIQUES[p.rubrique].cote === cote ? total + p.montant : total), 0);
}
