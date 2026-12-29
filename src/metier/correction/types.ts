export type NatureErreur =
  | 'compte'
  | 'sens'
  | 'montant'
  | 'calcul'
  | 'interpretation'
  | 'oubli'
  | 'classement'
  | 'report'
  | 'raisonnement'
  | 'presentation';

export type Partie = 'reponses' | 'journal' | 'comptes' | 'bilan';

/** Erreur expliquée. `cle` est stable d'une variante à l'autre. */
export interface Constat {
  cle: string;
  partie: Partie;
  element: string;
  reponse: string;
  attendue: string;
  nature: NatureErreur;
  /** Fausse quand la cause est seulement probable. */
  certaine: boolean;
  explication: string;
  regle: string;
  indice: string;
  methode: string;
  competence: string;
  consequences: string[];
  /** Élément du bureau où l'erreur se trouve. */
  elementId?: string;
}

export interface PointControle {
  cle: string;
  intitule: string;
  competence: string;
  /**
   * « consequence » : travail cohérent avec une erreur précédente, donc pas compté à nouveau.
   * « neutre » : travail absent à cause d'une erreur précédente ; il n'apporte ni ne retire de point.
   * « absent » : rien n'a été écrit. Le point n'est pas obtenu, mais ce n'est pas une erreur.
   */
  etat: 'juste' | 'faux' | 'consequence' | 'neutre' | 'absent';
}

export interface Correction {
  points: PointControle[];
  /** Dans l'ordre de résolution : la première est l'erreur à regarder d'abord. */
  erreurs: Constat[];
  /** Ce qui n'a pas été rempli : montré dans la correction, jamais suivi comme une erreur. Absent des corrections d'avant la version 0.5.2. */
  nonFaits?: Constat[];
  /** Présentation et libellés : jamais comptés comme des erreurs. */
  remarques: string[];
}

export const NATURES: Record<NatureErreur, string> = {
  compte: 'Mauvais compte',
  sens: 'Mauvais sens débit/crédit',
  montant: 'Montant incorrect',
  calcul: 'Erreur de calcul',
  interpretation: "Mauvaise interprétation de l'énoncé",
  oubli: 'Oubli',
  classement: 'Erreur de classement',
  report: 'Erreur de report',
  raisonnement: 'Erreur de raisonnement',
  presentation: 'Erreur de présentation',
};
