/**
 * Suivi des erreurs. Une erreur n'est corrigée que par un nouvel essai réussi, jamais par un clic.
 * Si la solution a été vue, corriger le même travail ne suffit plus : il faut réussir une variante ou,
 * quand l'exercice n'en a pas, le refaire depuis le début sans regarder la solution.
 */
import type { ErreurEtudiant, Tentative } from '../../donnees/modeles';
import type { Correction } from '../correction/types';

export const idErreur = (famille: string, cle: string) => `${famille}|${cle}`;
/** Un exercice réduit à une seule opération reste le même exercice. */
export const exerciceDeBase = (id: string) => id.split('~')[0]!;
export const solutionVue = (tentative: Tentative) => tentative.aides.some((a) => a.type === 'solution');

/** Erreurs créées ou modifiées par un essai terminé. */
export function suivreErreurs(existantes: ErreurEtudiant[], tentative: Tentative, correction: Correction, le: string): ErreurEtudiant[] {
  const { famille } = tentative.exercice;
  const connues = new Map(existantes.map((e) => [e.id, e]));
  const modifiees: ErreurEtudiant[] = [];
  const commises = new Set<string>();

  for (const constat of correction.erreurs) {
    const id = idErreur(famille, constat.cle);
    commises.add(id);
    const avant = connues.get(id);
    const vue = tentative.aides.some((a) => a.type === 'solution' && (!a.cle || a.cle === constat.cle));
    modifiees.push({
      id,
      etat: 'aCorriger',
      famille,
      exercice: tentative.exercice,
      tentativeId: tentative.id,
      constat,
      derniereLe: le,
      solutionVueLe: vue ? le : avant?.etat === 'aCorriger' ? avant.solutionVueLe : undefined,
      historique: [...(avant?.historique ?? []), { type: 'commise', le, tentativeId: tentative.id }],
    });
  }
  for (const erreur of existantes) {
    if (erreur.etat !== 'aCorriger' || erreur.famille !== famille || commises.has(erreur.id)) continue;
    if (!reussie(erreur, correction) || !essaiValable(erreur, tentative)) continue;
    modifiees.push({ ...erreur, etat: 'corrigee', historique: [...erreur.historique, { type: 'corrigee', le, tentativeId: tentative.id }] });
  }
  return modifiees;
}

/** Le même point est juste ; à défaut, la même compétence est réussie sans faute, ou la même partie est refaite. */
function reussie({ constat }: ErreurEtudiant, { points }: Correction) {
  const meme = points.find((p) => p.cle === constat.cle);
  if (meme) return meme.etat === 'juste';
  const lies = points.filter((p) => p.competence === constat.competence && p.etat !== 'neutre');
  if (lies.length > 0) return lies.every((p) => p.etat === 'juste');
  const prefixe = constat.partie === 'reponses' ? 'reponse:' : `${constat.partie}:`;
  return points.some((p) => p.cle.startsWith(prefixe) && p.etat === 'juste');
}

function essaiValable(erreur: ErreurEtudiant, tentative: Tentative) {
  if (solutionVue(tentative) && tentative.aides.some((a) => a.type === 'solution' && (!a.cle || a.cle === erreur.constat.cle))) return false;
  if (!erreur.solutionVueLe) return true;
  if (tentative.type !== 'neuve' || tentative.commenceeLe <= erreur.solutionVueLe) return false;
  const variante = exerciceDeBase(tentative.exerciceId) !== exerciceDeBase(erreur.exercice.id);
  return variante || !tentative.exercice.generation;
}

/** Affichage de la solution : le noter change la façon de corriger l'erreur. */
export function noterSolutionVue(erreurs: ErreurEtudiant[], tentativeId: string, le: string, cle?: string): ErreurEtudiant[] {
  return erreurs
    .filter((e) => e.etat === 'aCorriger' && !e.solutionVueLe && e.tentativeId === tentativeId && (!cle || e.constat.cle === cle))
    .map((e) => ({ ...e, solutionVueLe: le, historique: [...e.historique, { type: 'solutionVue' as const, le, tentativeId }] }));
}

export const occurrences = (erreur: ErreurEtudiant) => erreur.historique.filter((h) => h.type === 'commise').length;
