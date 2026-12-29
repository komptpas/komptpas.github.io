import type { Niveau, Paquet } from '../contenu/types';
import type { ModeleJournal, ReglagesBureau } from '../metier/bureau/types';
import type { Constat, Correction } from '../metier/correction/types';
import type { Exercice } from '../metier/exercices/types';

/** Types des données d'un profil. Les dates sont des textes ISO 8601. */

export interface Preferences {
  id: 'preferences';
  tailleTexte: 'normale' | 'grande' | 'tresGrande';
  menuReduit: boolean;
  progressionMasquee: boolean;
  rappelSauvegarde: boolean;
  /** Papier et présentation des nouveaux bureaux. */
  bureau: ReglagesBureau;
  /** Outils toujours visibles à côté des feuilles. */
  outilsRapides: OutilRapide[];
  /** Raccourcis à une seule lettre, hors des champs de saisie. */
  raccourcisLettres: boolean;
}
export type OutilRapide = 'selection' | 'main' | 'compteT' | 'fiche' | 'journal' | 'bilanSimple' | 'texte' | 'stylo' | 'surligneur' | 'gomme' | 'trait' | 'fleche' | 'rectangle' | 'ellipse' | 'calculatrice';

export const PREFERENCES_DEFAUT: Preferences = {
  id: 'preferences',
  tailleTexte: 'normale',
  menuReduit: false,
  progressionMasquee: false,
  rappelSauvegarde: true,
  bureau: { papier: 'blanche', mode: 'continue' },
  outilsRapides: ['selection', 'compteT', 'texte', 'stylo', 'surligneur', 'gomme', 'trait', 'calculatrice'],
  raccourcisLettres: true,
};

/** Modèles de journaux de l'étudiant : leur structure, jamais une écriture. */
export interface ModelesJournal {
  id: 'modelesJournal';
  modeles: ModeleJournal[];
}

/** Dernier travail ouvert : permet de le reprendre exactement au même endroit. */
export interface Activite {
  id: 'activite';
  type: 'note' | 'cours' | 'exercice' | 'examen';
  cibleId: string;
  titre: string;
  chemin: string;
  le: string;
  curseur?: number;
  defilement?: number;
}

export interface SuiviSauvegarde {
  id: 'sauvegarde';
  derniereLe?: string;
  chiffree?: boolean;
  rappelReporteAu?: string;
}

export interface Modification {
  id: 'modification';
  le: string;
}

export interface Note {
  id: string;
  /** « feuilles » : bureau libre, dont le contenu est dans « travaux » sous le même identifiant. */
  genre?: 'feuilles';
  titre: string;
  texte: string;
  creeLe: string;
  modifieLe: string;
}

export type Mode = 'apprentissage' | 'autonome' | 'examen';
export type TypeAide = 'consigne' | 'methode' | 'exemple' | 'blocage' | 'definition' | 'indice' | 'explication' | 'solution';

/** Un essai, conservé pour toujours. Son bureau est dans « travaux », sous le même identifiant. */
export interface Tentative {
  id: string;
  exerciceId: string;
  /** Copie de l'exercice tel qu'il a été fait : une mise à jour des cours ne change jamais un ancien essai. */
  exercice: Exercice;
  titre: string;
  mode: Mode;
  /** « correction » : reprise d'un travail déjà corrigé, à partir de l'essai `origineId`. */
  type: 'neuve' | 'correction';
  origineId?: string;
  commenceeLe: string;
  modifieeLe: string;
  termineeLe?: string;
  aides: { type: TypeAide; cle?: string; le: string }[];
  /** Examen chronométré : heure de fin, fixée au départ. */
  echeance?: string;
  planAutorise: boolean;
  /** Absent : autorisée. */
  calculatriceAutorisee?: boolean;
}

export interface CorrectionEnregistree extends Correction {
  id: string;
  le: string;
  /** Étape d'aide atteinte pour chaque erreur : 0 diagnostic, 1 indice, 2 explication, 3 solution. */
  revele: Record<string, number>;
}

export interface EvenementErreur {
  type: 'commise' | 'solutionVue' | 'corrigee';
  /** Vrai quand rien n'avait été écrit : compté à tort avant la version 0.5.2, conservé pour mémoire. */
  nonFait?: boolean;
  le: string;
  tentativeId: string;
}

export interface ErreurEtudiant {
  id: string;
  /** « ecartee » : seulement des réponses vides, comptées à tort avant la version 0.5.2. Rien n'est effacé. */
  etat: 'aCorriger' | 'corrigee' | 'ecartee';
  famille: string;
  /** Exercice où l'erreur a été commise la dernière fois. */
  exercice: Exercice;
  tentativeId: string;
  constat: Constat;
  derniereLe: string;
  /** La solution a été affichée : il faudra réussir une variante, ou refaire l'exercice depuis le début. */
  solutionVueLe?: string;
  historique: EvenementErreur[];
}

export type NomListe = 'favoris' | 'aRefaire';
export interface EntreeListe {
  /** `liste:exerciceId` */
  id: string;
  liste: NomListe;
  exercice: Exercice;
  le: string;
}

/** Exercice créé à la demande, ou informations propres à un exercice du cours. */
export interface FicheExercice {
  id: string;
  exercice?: Exercice;
  creeLe?: string;
  solutionVueLe?: string;
}

export interface Objectif {
  id: 'objectif';
  chapitreIds: string[];
}

export interface AutoEvaluation {
  id: string;
  etat: 'nonEtudiee' | 'enCours' | 'aRetravailler' | 'penseAvoirCompris' | 'acquise';
}

/** Repère d'un document : chapitre (niveau 1) ou section (niveau 2), avec sa page dans le PDF. */
export interface EntreePlan {
  id: string;
  niveau: 1 | 2;
  titre: string;
  page: number;
}

export type TypeDocument = 'syllabus' | 'exercices' | 'corrige' | 'autre';

/** Fiche d'un PDF. Son contenu et son texte sont dans « fichiers » (identifiants `id` et `texte:id`). */
export interface DocumentImporte {
  id: string;
  nom: string;
  type: TypeDocument;
  niveau: Niveau | null;
  taille: number;
  nbPages: number;
  empreinte: string;
  importeLe: string;
  /** Pages dont le texte n'a pas pu être lu : le document n'est alors analysé que partiellement. */
  pagesSansTexte: number[];
  plan: EntreePlan[];
  /** Vrai quand l'utilisateur a relu le découpage proposé. */
  planVerifie: boolean;
  dernierePage?: number;
  /** Source de cours choisie par l'utilisateur ; `null` : aucune, même si le fichier correspond. */
  sourceId?: string | null;
}

/** Fichier de cours privé, conservé dans « contenus ». */
export interface PaquetImporte {
  id: string;
  type: 'paquet';
  importeLe: string;
  paquet: Paquet;
}