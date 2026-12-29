/** Vie d'un exercice : création, essais, validation, correction et suivi. Relie les règles métier au stockage. */
import type { ExamenDeCours, ExerciceDeCours, Matiere } from '../contenu/types';
import { appliquerOperations, lire, lister, type Operation } from '../donnees/depot';
import type {
  Activite,
  AutoEvaluation,
  CorrectionEnregistree,
  EntreeListe,
  ErreurEtudiant,
  FicheExercice,
  Mode,
  NomListe,
  Objectif,
  Tentative,
} from '../donnees/modeles';
import { bureauInitial } from '../metier/bureau/contenu';
import type { ReglagesBureau, TravailBureau } from '../metier/bureau/types';
import { corriger } from '../metier/correction/corriger';
import { MODELES } from '../metier/exercices/modeles';
import type { Exercice } from '../metier/exercices/types';
import { exerciceDeBase, noterSolutionVue, reclasserCorrection, reclasserErreur, suivreErreurs } from '../metier/suivi/erreurs';
import { resultatsParCompetence, suggerer } from '../metier/suivi/progression';
import { chargerCatalogue } from './cours';
import type { Enregistreur } from './enregistreur';

const mettre = (magasin: Extract<Operation, { type: 'mettre' }>['magasin'], valeur: { id: string }): Operation => ({ type: 'mettre', magasin, valeur });
const maintenant = () => new Date().toISOString();

/* ---------- Lecture ---------- */

/** Exercice du cours présenté comme les autres ; `null` s'il n'a pas de solution structurée. */
export function exerciceDuCours(e: ExerciceDeCours, matiere: Matiere, chapitreId: string): Exercice | null {
  if (!e.resolution) return null;
  return {
    id: e.id,
    version: 1,
    famille: e.id,
    titre: `Exercice ${e.numero} : ${e.titre}`,
    categorie: 'cible',
    origine: 'cours',
    niveau: matiere.niveau,
    matiereId: matiere.id,
    chapitreIds: [chapitreId],
    competences: e.competences,
    difficulte: e.resolution.difficulte,
    pages: e.pages,
    enonce: e.enonce,
    ...(e.annexes ? { annexes: e.annexes } : {}),
    methode: e.resolution.methode,
    consigne: e.resolution.consigne,
    resolution: e.resolution.solution,
    remarque: e.remarque,
    duree: e.resolution.duree,
  };
}

/** Examen de la bibliothèque. Il est prêt et vérifié : rien n'est créé au moment de commencer. */
export function examenDuCours(e: ExamenDeCours, matiere: Matiere): Exercice | null {
  const exercice = exerciceDuCours(e, matiere, e.chapitreIds[0]!);
  return (
    exercice && {
      ...exercice,
      titre: e.titre,
      categorie: 'synthese',
      origine: e.origine === 'syllabus' ? 'cours' : 'genere',
      chapitreIds: e.chapitreIds,
      examen: { type: e.type, description: e.description, autorisations: e.autorisations },
    }
  );
}
const examensDuCours = (matieres: Matiere[]) => matieres.flatMap((m) => (m.examens ?? []).map((e) => examenDuCours(e, m)).filter((e) => e !== null));

const exercicesDuCours = (matieres: Matiere[]) =>
  matieres.flatMap((m) => m.chapitres.flatMap((c) => c.exercices.map((e) => exerciceDuCours(e, m, c.id)).filter((e) => e !== null)));

/** Les essais d'une ancienne version du site, sans exercice joint, ne peuvent pas être rouverts. */
export const listerTentatives = async (profilId: string) =>
  (await lister<Tentative>('tentatives', profilId)).filter((t) => t.exercice?.resolution);
export const listerErreurs = async (profilId: string) => (await lister<ErreurEtudiant>('erreurs', profilId)).filter((e) => e.constat && e.exercice);
export const listerListes = async (profilId: string) => (await lister<EntreeListe>('listes', profilId)).filter((l) => l.exercice);

/** Tout ce qu'il faut pour les espaces Exercices, Erreurs, Progression, Favoris et pour les suggestions. */
export async function chargerSuivi(profilId: string) {
  const [catalogue, tentatives, corrections, erreurs, evaluations, listes, objectif, activite] = await Promise.all([
    chargerCatalogue(profilId),
    listerTentatives(profilId),
    lister<CorrectionEnregistree>('corrections', profilId),
    listerErreurs(profilId),
    lister<AutoEvaluation>('autoevaluations', profilId),
    listerListes(profilId),
    lire<Objectif>('parametres', profilId, 'objectif'),
    lire<Activite>('parametres', profilId, 'activite'),
  ]);
  const parId = new Map(corrections.filter((c) => c.points).map((c) => [c.id, c]));
  const resultats = resultatsParCompetence(tentatives, parId);
  return {
    catalogue,
    tentatives: tentatives.sort((a, b) => b.modifieeLe.localeCompare(a.modifieeLe)),
    corrections: parId,
    erreurs,
    evaluations,
    listes,
    objectif: objectif?.chapitreIds ?? [],
    resultats,
    duCours: exercicesDuCours(catalogue.matieres),
    examens: examensDuCours(catalogue.matieres),
    suggestions: suggerer({
      matieres: catalogue.matieres,
      modeles: MODELES,
      tentatives,
      erreurs,
      evaluations,
      resultats,
      objectif: objectif?.chapitreIds ?? [],
      dernierCours: activite?.type === 'cours' ? activite.cibleId : undefined,
    }),
  };
}
export type Suivi = Awaited<ReturnType<typeof chargerSuivi>>;

export async function trouverExercice(suivi: Suivi, profilId: string, id: string): Promise<Exercice | undefined> {
  return (
    suivi.duCours.find((e) => e.id === id) ??
    suivi.examens.find((e) => e.id === id) ??
    (await lire<FicheExercice>('exercices', profilId, id))?.exercice ??
    suivi.tentatives.find((t) => t.exerciceId === id)?.exercice ??
    suivi.listes.find((l) => l.exercice.id === id)?.exercice ??
    suivi.erreurs.find((e) => e.exercice.id === id)?.exercice
  );
}

export async function chargerEssai(profilId: string, id: string) {
  const [tentative, travail, correction] = await Promise.all([
    lire<Tentative>('tentatives', profilId, id),
    lire<TravailBureau>('travaux', profilId, id),
    lire<CorrectionEnregistree>('corrections', profilId, id),
  ]);
  if (!tentative?.exercice || !travail?.contenu) return null;
  return { tentative, travail, correction: correction?.points ? correction : undefined };
}

/* ---------- Essais ---------- */

export const conserverExercice = (enregistreur: Enregistreur, exercice: Exercice) =>
  enregistreur.programmer(mettre('exercices', { id: exercice.id, exercice, creeLe: maintenant() } as FicheExercice));

export interface OptionsEssai {
  mode: Mode;
  /** Minutes ; absent pour un essai sans limite de temps. */
  minutes?: number;
  planAutorise?: boolean;
  calculatriceAutorisee?: boolean;
  /** Papier et présentation choisis dans les paramètres. */
  reglages?: ReglagesBureau;
  /** Reprise d'un travail déjà corrigé. */
  origine?: { tentative: Tentative; travail: TravailBureau };
}

export async function commencer(enregistreur: Enregistreur, exercice: Exercice, options: OptionsEssai): Promise<string> {
  const id = crypto.randomUUID();
  const le = maintenant();
  const { origine } = options;
  const tentative: Tentative = {
    id,
    exerciceId: exercice.id,
    exercice,
    titre: exercice.titre,
    mode: options.mode,
    type: origine ? 'correction' : 'neuve',
    ...(origine ? { origineId: origine.tentative.id } : {}),
    commenceeLe: le,
    modifieeLe: le,
    aides: [],
    ...(options.minutes ? { echeance: new Date(Date.parse(le) + options.minutes * 60_000).toISOString() } : {}),
    planAutorise: options.planAutorise ?? true,
    ...(options.calculatriceAutorisee === false ? { calculatriceAutorisee: false } : {}),
  };
  const travail: TravailBureau = origine ? { ...structuredClone(origine.travail), id } : bureauInitial(exercice, id, options.reglages);
  enregistreur.programmer(mettre('tentatives', tentative), mettre('travaux', travail));
  if (!(await enregistreur.vider())) throw new Error("L'exercice n'a pas pu être ouvert, car l'enregistrement a échoué. Réessaie.");
  return id;
}

export const activiteEssai = (tentative: Tentative): Operation =>
  mettre('parametres', {
    id: 'activite',
    type: tentative.mode === 'examen' ? 'examen' : 'exercice',
    cibleId: tentative.id,
    titre: tentative.titre,
    chemin: `/bureau/${tentative.id}`,
    le: maintenant(),
  } as Activite);

/** Corrige et clôt l'essai. L'essai, sa correction et les erreurs sont écrits ensemble, ou pas du tout. */
export async function terminer(profilId: string, enregistreur: Enregistreur, tentativeId: string): Promise<void> {
  if (!(await enregistreur.vider())) throw new Error("Ton travail n'a pas pu être enregistré. Il est toujours à l'écran : réessaie.");
  const essai = await chargerEssai(profilId, tentativeId);
  if (!essai) throw new Error('Cet exercice est introuvable.');
  if (essai.tentative.termineeLe) return;
  const { travail } = essai;
  const lu = (await lire<FicheExercice>('exercices', profilId, essai.tentative.exerciceId))?.solutionVueLe;
  // Corrigé ouvert dans le cours pendant l'essai : il compte comme une solution vue.
  const tentative: Tentative = lu && lu > essai.tentative.commenceeLe ? { ...essai.tentative, aides: [...essai.tentative.aides, { type: 'solution', le: lu }] } : essai.tentative;
  // Un examen rouvert après la fin du temps garde l'heure prévue.
  const le = tentative.echeance && tentative.echeance < maintenant() ? tentative.echeance : maintenant();
  const correction = corriger(tentative.exercice, travail.contenu);
  const erreurs = suivreErreurs(await listerErreurs(profilId), tentative, correction, le);
  const revele = Object.fromEntries(
    [...correction.erreurs, ...(correction.nonFaits ?? [])].map((e) => [e.cle, Math.max(0, ...tentative.aides.map((a) => (a.cle === e.cle ? (NIVEAU_AIDE[a.type] ?? 0) : 0)))]),
  );
  const activite = await lire<Activite>('parametres', profilId, 'activite');
  await appliquerOperations(profilId, [
    mettre('tentatives', { ...tentative, termineeLe: le, modifieeLe: le } as Tentative),
    mettre('corrections', { ...correction, id: tentativeId, le, revele } as CorrectionEnregistree),
    ...erreurs.map((e) => mettre('erreurs', e)),
    ...(activite?.cibleId === tentativeId ? [{ type: 'supprimer', magasin: 'parametres', id: 'activite' } as Operation] : []),
  ]);
}
const NIVEAU_AIDE: Partial<Record<Tentative['aides'][number]['type'], number>> = { indice: 1, explication: 2, solution: 3 };

/** Dévoile une étape de la correction. `cle` absent : toute la solution. */
export async function devoiler(profilId: string, correction: CorrectionEnregistree, etape: number, cle?: string) {
  const revele = { ...correction.revele };
  for (const e of [...correction.erreurs, ...(correction.nonFaits ?? [])]) if (!cle || e.cle === cle) revele[e.cle] = Math.max(revele[e.cle] ?? 0, etape);
  const suivante = { ...correction, revele };
  const vues = etape >= 3 ? noterSolutionVue(await listerErreurs(profilId), correction.id, maintenant(), cle) : [];
  await appliquerOperations(profilId, [mettre('corrections', suivante), ...vues.map((e) => mettre('erreurs', e))]);
  return suivante;
}

/** L'exercice corrigé est montré en entier : toutes ses erreurs à corriger ont donc leur solution vue. */
export async function devoilerExercice(profilId: string, exerciceId: string) {
  const base = exerciceDeBase(exerciceId);
  const liees = (await listerErreurs(profilId)).filter((e) => exerciceDeBase(e.exercice.id) === base);
  for (const tentativeId of new Set(liees.map((e) => e.tentativeId))) {
    const correction = await lire<CorrectionEnregistree>('corrections', profilId, tentativeId);
    if (correction?.points && correction.erreurs.some((e) => (correction.revele[e.cle] ?? 0) < 3)) await devoiler(profilId, correction, 3);
  }
  const vues = (await listerErreurs(profilId)).filter((e) => exerciceDeBase(e.exercice.id) === base).flatMap((e) => noterSolutionVue([e], e.tentativeId, maintenant()));
  if (vues.length > 0) await appliquerOperations(profilId, vues.map((e) => mettre('erreurs', e)));
}

/** Le corrigé a été lu dans le cours : les erreurs de cet exercice ne se corrigent plus par simple recopie. */
export async function noterCorrigeLu(profilId: string, exerciceId: string) {
  const le = maintenant();
  const erreurs = (await listerErreurs(profilId)).filter((e) => e.exercice.id === exerciceId).flatMap((e) => noterSolutionVue([e], e.tentativeId, le));
  await appliquerOperations(profilId, [mettre('exercices', { id: exerciceId, solutionVueLe: le } as FicheExercice), ...erreurs.map((e) => mettre('erreurs', e))]);
}

/**
 * Avant la version 0.5.2, chaque réponse vide était enregistrée comme une erreur. Range ces réponses à part, une fois par profil.
 * Rien n'est effacé et aucun travail n'est modifié : tout est écrit ensemble, ou pas du tout.
 */
export async function reclasserReponsesVides(profilId: string): Promise<void> {
  const [corrections, tentatives, erreurs] = await Promise.all([lister<CorrectionEnregistree>('corrections', profilId), listerTentatives(profilId), listerErreurs(profilId)]);
  const essais = new Map(tentatives.map((t) => [t.id, t]));
  const reclassees = new Map<string, CorrectionEnregistree>();
  for (const correction of corrections) {
    if (!correction.points || correction.nonFaits) continue;
    const travail = await lire<TravailBureau>('travaux', profilId, correction.id);
    const tentative = essais.get(correction.id);
    if (tentative && travail?.contenu) reclassees.set(correction.id, reclasserCorrection(correction, corriger(tentative.exercice, travail.contenu)));
  }
  const corrigees = erreurs.map((e) => reclasserErreur(e, reclassees, essais)).filter((e) => e !== null);
  await appliquerOperations(profilId, [
    ...[...reclassees.values()].map((c) => mettre('corrections', c)),
    ...corrigees.map((e) => mettre('erreurs', e)),
    mettre('parametres', { id: 'reponsesVides', le: maintenant() } as { id: string }),
  ]);
}

/* ---------- Listes ---------- */

export const estDans = (listes: EntreeListe[], liste: NomListe, exerciceId: string) => listes.some((l) => l.liste === liste && l.exercice.id === exerciceId);

export async function basculerListe(profilId: string, liste: NomListe, exercice: Exercice, present: boolean) {
  const id = `${liste}:${exercice.id}`;
  await appliquerOperations(profilId, [
    present ? { type: 'supprimer', magasin: 'listes', id } : mettre('listes', { id, liste, exercice, le: maintenant() } as EntreeListe),
  ]);
}
