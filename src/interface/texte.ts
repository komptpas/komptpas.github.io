import type { AutoEvaluation, Mode } from '../donnees/modeles';
import type { Difficulte } from '../metier/exercices/types';

const LOCALE = 'fr-BE';

export const NOMS_MODES: Record<Mode, string> = { apprentissage: 'Mode apprentissage', autonome: 'Pratique autonome', examen: 'Mode examen' };
export const NIVEAUX_DIFFICULTE: Record<Difficulte, string> = { 1: 'Découverte', 2: 'Application', 3: 'Approfondissement', 4: 'Maîtrise', 5: 'Synthèse' };
export const ETATS_NOTION: Record<AutoEvaluation['etat'], string> = {
  nonEtudiee: 'Pas encore étudiée',
  enCours: "En cours d'apprentissage",
  aRetravailler: 'À retravailler',
  penseAvoirCompris: 'Je pense avoir compris',
  acquise: 'Acquise selon moi',
};

export function dateHeure(iso: string) {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));
}

export function dateCourte(iso: string) {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

export function taille(octets: number) {
  const unites = ['octets', 'Ko', 'Mo', 'Go'];
  const rang = octets < 1024 ? 0 : Math.min(3, Math.floor(Math.log2(octets) / 10));
  const nombre = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: rang > 1 ? 1 : 0 }).format(octets / 1024 ** rang);
  return `${nombre} ${unites[rang]}`;
}

/** Montant en centimes, affiché en euros à la belge. */
export function montant(centimes: number) {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(centimes / 100);
}

/** Message lisible : les détails techniques du navigateur ne sont pas affichés. */
export function messageErreur(erreur: unknown) {
  if (erreur instanceof DOMException) {
    return erreur.name === 'QuotaExceededError'
      ? "Il n'y a plus assez d'espace disponible. Rien n'a été modifié."
      : "Le navigateur n'a pas pu terminer l'opération. Rien n'a été modifié. Réessaie.";
  }
  return erreur instanceof Error ? erreur.message : 'Une erreur est survenue. Réessaie.';
}
