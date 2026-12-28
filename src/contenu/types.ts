import type { Difficulte, Resolution } from '../metier/exercices/types';

/**
 * Format des contenus pédagogiques. Le contenu publié avec le site et les fichiers de cours privés (.kpcours)
 * utilisent exactement la même structure. Tout changement incompatible augmente VERSION_FORMAT_COURS.
 */
export const FORMAT_COURS = 'komptpas-cours';
export const VERSION_FORMAT_COURS = 1;

export type Niveau = 'B1' | 'B2';
export const NIVEAUX: readonly Niveau[] = ['B1', 'B2'];

export interface Ligne {
  intitule: string;
  /** Montant en euros. */
  montant: number;
}
export interface Rubrique {
  intitule: string;
  lignes: Ligne[];
}

/** Les textes acceptent uniquement **le gras**. Aucun code HTML n'est interprété. */
export type Bloc =
  | { type: 'texte'; texte: string }
  | { type: 'liste'; elements: string[]; ordonnee?: boolean }
  | { type: 'definition'; terme: string; texte: string }
  | { type: 'retenir'; texte: string }
  | { type: 'attention'; texte: string }
  | { type: 'regle'; texte: string; source: string; periode?: string }
  | { type: 'tableau'; legende: string; entetes: string[]; lignes: string[][] }
  | { type: 'bilan'; titre: string; actif: Rubrique[]; passif: Rubrique[] }
  /** Image jointe au contenu, jamais chargée depuis un autre site. */
  | { type: 'image'; donnees: string; description: string }
  | { type: 'exemple'; titre: string; enonce: Bloc[]; etapes: { titre: string; blocs: Bloc[] }[] };

/** Document joint à un exercice, à ouvrir sur le bureau. */
export interface Annexe {
  id: string;
  titre: string;
  genre: 'facture' | 'extrait' | 'balance' | 'document';
  pages: Bloc[][];
}

/** Document de référence : texte officiel en ligne, ou syllabus que chaque utilisateur importe lui-même. */
export interface Source {
  id: string;
  type: 'officiel' | 'syllabus';
  titre: string;
  url?: string;
  verifieLe?: string;
  /** Empreinte SHA-256 du PDF : relie automatiquement le document importé à ce contenu. */
  empreinte?: string;
}

export interface Pages {
  source: string;
  debut: number;
  fin?: number;
}

export interface Competence {
  id: string;
  intitule: string;
}

export type Origine = 'komptpas' | 'syllabus';

export interface Notion {
  id: string;
  titre: string;
  origine: Origine;
  competences: Competence[];
  blocs: Bloc[];
  pages?: Pages;
}

export interface ExerciceDeCours {
  id: string;
  numero: string;
  titre: string;
  origine: Origine;
  pages?: Pages;
  competences: string[];
  enonce: Bloc[];
  annexes?: Annexe[];
  corrige?: { auteur: 'professeur' | 'komptpas'; blocs: Bloc[] };
  /** Observation distincte de l'énoncé : ambiguïté, terme ancien, erreur relevée. */
  remarque?: string;
  /** Solution structurée : permet de faire l'exercice dans le bureau et de le corriger. Montants en centimes. */
  resolution?: { difficulte: Difficulte; duree: number; consigne: string; methode: string[]; solution: Resolution };
}

export type TypeExamen = 'interrogation' | 'synthese' | 'blanc';
/** Ce que l'examen permet d'utiliser. */
export interface Autorisations {
  plan: boolean;
  calculatrice: boolean;
}
/** Examen préparé et vérifié à l'avance. Il a toujours une solution structurée. */
export interface ExamenDeCours extends ExerciceDeCours {
  type: TypeExamen;
  description: string;
  chapitreIds: string[];
  autorisations: Autorisations;
}

export interface Chapitre {
  id: string;
  numero: number;
  titre: string;
  resume?: string;
  pages?: Pages;
  notions: Notion[];
  exercices: ExerciceDeCours[];
}

export interface Matiere {
  id: string;
  niveau: Niveau;
  titre: string;
  chapitres: Chapitre[];
  examens?: ExamenDeCours[];
}

export interface CompteDeCours {
  numero: string;
  intitule: string;
}

export interface Paquet {
  format: typeof FORMAT_COURS;
  versionFormat: number;
  id: string;
  /** Augmente à chaque nouvelle version du même fichier. */
  revision: number;
  titre: string;
  sources: Source[];
  comptes: CompteDeCours[];
  matieres: Matiere[];
}
