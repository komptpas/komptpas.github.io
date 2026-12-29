/**
 * Un exercice est une donnée : son énoncé, sa solution de référence et ses règles de validation.
 * Il ne dépend ni de l'écran, ni de la façon dont il a été créé. Les montants sont en centimes.
 */
import type { Annexe, Autorisations, Bloc, Niveau, Pages, TypeExamen } from '../../contenu/types';

export type Categorie = 'cible' | 'combine' | 'synthese';
export type Sens = 'D' | 'C';
export type Difficulte = 1 | 2 | 3 | 4 | 5;
export type CleRubrique = 'immobilises' | 'circulants' | 'propres' | 'long' | 'court';
export type Travail = 'journal' | 'comptes' | 'bilan';

/** Compte ou poste utilisé par l'exercice. */
export interface CompteUtilise {
  cle: string;
  /** Débuts de numéros acceptés dans le PCMN ; vide pour un poste sans compte précis. */
  numeros: string[];
  intitule: string;
  /** Autres noms acceptés. */
  alias: string[];
  nature: 'bilan' | 'charge' | 'produit';
  rubrique?: CleRubrique;
  /** Pourquoi ce poste se place dans cette rubrique. */
  explication: string;
}

export interface LigneEcriture {
  cle: string;
  sens: Sens;
  montant: number;
}

export interface OperationComptable {
  /** Identifiant stable d'une variante à l'autre : sert à suivre une même difficulté. */
  id: string;
  numero: string;
  date: string;
  libelle: string;
  /** Phrase de l'énoncé. */
  enonce: string;
  lignes: LigneEcriture[];
  explication: string;
  competence: string;
}

export interface Question {
  id: string;
  intitule: string;
  /** Réponses proposées ; absent pour un montant à écrire. */
  choix?: string[];
  /** Réponses acceptées ; un montant est en centimes. */
  attendu: string[] | number;
  explication: string;
  competence: string;
  /** Résultat calculé à partir d'autres réponses : permet de reconnaître une erreur reportée. */
  formule?: { question: string; signe: 1 | -1 }[];
  /** Montant de l'énoncé qui s'ajoute à la formule, en centimes ; négatif s'il se retire. */
  donnee?: number;
}

/** Élément de l'énoncé à ne pas reprendre dans le bilan. */
export interface Intrus {
  cle: string;
  intitule: string;
  alias: string[];
  montant: number;
  explication: string;
}

export interface Resolution {
  comptes: CompteUtilise[];
  /** Montants de départ, toujours positifs ; le côté dépend de la rubrique. */
  ouverture: { cle: string; montant: number }[];
  /** Poste dont le montant n'est pas donné (le capital). */
  aCalculer?: string;
  operations: OperationComptable[];
  intrus: Intrus[];
  questions: Question[];
  travaux: Travail[];
  /** Compétences évaluées par le bilan. */
  competencesBilan?: { classer: Record<CleRubrique, string>; calculer: string; construire: string };
  /** Absent : les soldes ne sont pas demandés. */
  competenceSolde?: string;
  numerosExiges: boolean;
  /** Écart d'arrondi accepté, en centimes, quand plusieurs façons d'arrondir sont défendables. */
  tolerance?: number;
}

export type Origine = 'cours' | 'genere' | 'combinaison';

export interface Exercice {
  id: string;
  version: number;
  /** Regroupe un exercice et ses variantes. */
  famille: string;
  titre: string;
  categorie: Categorie;
  origine: Origine;
  niveau: Niveau;
  matiereId: string;
  chapitreIds: string[];
  competences: string[];
  difficulte: Difficulte;
  pages?: Pages;
  enonce: Bloc[];
  /** Factures, extraits de compte et autres pièces à consulter. */
  annexes?: Annexe[];
  /** Présent pour un examen de la bibliothèque : ses règles sont fixées à l'avance. */
  examen?: { type: TypeExamen; description: string; autorisations: Autorisations };
  /** Étapes de la méthode, révélées une à une par l'aide. */
  methode: string[];
  /** Reformulation de la consigne. */
  consigne: string;
  resolution: Resolution;
  remarque?: string;
  /** Durée conseillée en mode examen, en minutes. */
  duree: number;
  /** Modèles et graine qui ont produit cet exercice. */
  generation?: { modeles: string[]; graine: number };
}

export interface Modele {
  id: string;
  version: number;
  titre: string;
  description: string;
  categorie: Categorie;
  niveau: Niveau;
  matiereId: string;
  chapitreIds: string[];
  competences: string[];
  difficultes: Difficulte[];
  /** Seulement des réponses courtes : se combine librement avec un grand travail. */
  courts?: true;
  generer: (alea: Alea, difficulte: Difficulte) => ContenuGenere;
}

export type ContenuGenere = Pick<Exercice, 'enonce' | 'methode' | 'consigne' | 'resolution' | 'duree' | 'annexes'> & { competences?: string[] };

export interface Alea {
  entier: (min: number, max: number) => number;
  /** Montant rond, jamais déjà utilisé dans l'exercice, en centimes. */
  montant: (min: number, max: number, pas: number) => number;
  choisir: <T>(liste: readonly T[]) => T;
  melanger: <T>(liste: readonly T[]) => T[];
}
