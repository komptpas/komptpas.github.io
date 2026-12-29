/**
 * Suivi des erreurs. Une erreur n'est corrigée que par un nouvel essai réussi, jamais par un clic.
 * Si la solution a été vue, corriger le même travail ne suffit plus : il faut réussir une variante ou,
 * quand l'exercice n'en a pas, le refaire depuis le début sans regarder la solution.
 */
import type { CorrectionEnregistree, ErreurEtudiant, Tentative } from '../../donnees/modeles';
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
    // Reprise validée sans toucher à ce point : c'est la même erreur, pas une nouvelle.
    const inchangee = tentative.type === 'correction' && avant?.etat === 'aCorriger' && avant.constat.reponse === constat.reponse;
    modifiees.push({
      id,
      etat: 'aCorriger',
      famille,
      exercice: tentative.exercice,
      tentativeId: tentative.id,
      constat,
      derniereLe: inchangee ? avant.derniereLe : le,
      solutionVueLe: vue ? le : avant?.etat === 'aCorriger' ? avant.solutionVueLe : undefined,
      historique: [...(avant?.historique ?? []), ...(inchangee ? [] : [{ type: 'commise' as const, le, tentativeId: tentative.id }])],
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

export const occurrences = (erreur: ErreurEtudiant) => erreur.historique.filter((h) => h.type === 'commise' && !h.nonFait).length;

/** Range à part les réponses vides d'une ancienne correction. Les points obtenus et l'aide consultée ne changent pas. */
export function reclasserCorrection(ancienne: CorrectionEnregistree, recalculee: Correction): CorrectionEnregistree {
  const vides = new Set((recalculee.nonFaits ?? []).map((c) => c.cle));
  const absents = new Set(recalculee.points.filter((p) => p.etat === 'absent').map((p) => p.cle));
  return {
    ...ancienne,
    points: ancienne.points.map((p) => (p.etat === 'faux' && absents.has(p.cle) ? { ...p, etat: 'absent' } : p)),
    erreurs: ancienne.erreurs.filter((e) => !vides.has(e.cle)),
    nonFaits: ancienne.erreurs.filter((e) => vides.has(e.cle)),
  };
}

/** Remet une erreur dans l'état où elle serait sans les réponses vides comptées à tort ; `null` si rien ne change. */
export function reclasserErreur(erreur: ErreurEtudiant, corrections: Map<string, CorrectionEnregistree>, tentatives: Map<string, Tentative>): ErreurEtudiant | null {
  const { cle } = erreur.constat;
  const historique = erreur.historique.map((h) => (h.type === 'commise' && corrections.get(h.tentativeId)?.nonFaits?.some((c) => c.cle === cle) ? { ...h, nonFait: true } : h));
  if (historique.every((h, i) => h === erreur.historique[i])) return null;
  const derniere = historique.findLast((h) => h.type === 'commise' && !h.nonFait);
  if (!derniere) return { ...erreur, etat: 'ecartee', historique };
  const suite = historique.slice(historique.indexOf(derniere) + 1);
  const constat = corrections.get(derniere.tentativeId)?.erreurs.find((c) => c.cle === cle) ?? erreur.constat;
  const exercice = tentatives.get(derniere.tentativeId)?.exercice ?? erreur.exercice;
  return {
    ...erreur,
    etat: suite.some((h) => h.type === 'corrigee') ? 'corrigee' : 'aCorriger',
    exercice,
    constat,
    tentativeId: derniere.tentativeId,
    derniereLe: derniere.le,
    historique,
  };
}
