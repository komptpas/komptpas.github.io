/** Pages chargées à la demande : le premier affichage ne télécharge que l'accueil et le menu. */
import { lazy, type ComponentType } from 'react';

const chargeurs: (() => Promise<unknown>)[] = [];

function differer<M extends Record<N, ComponentType>, N extends string>(charger: () => Promise<M>, nom: N) {
  if (!chargeurs.includes(charger)) chargeurs.push(charger);
  return lazy(async () => ({ default: (await charger())[nom] as ComponentType }));
}

const bureau = () => import('./pages/Bureau');
const cours = () => import('./pages/Cours');
const exercices = () => import('./pages/Exercices');
const notes = () => import('./pages/Notes');

export const Bureau = differer(bureau, 'Bureau');
export const BureauLibre = differer(bureau, 'BureauLibre');
export const MesCours = differer(cours, 'MesCours');
export const PageChapitre = differer(cours, 'PageChapitre');
export const PagePlanComptable = differer(cours, 'PagePlanComptable');
export const Exercices = differer(exercices, 'Exercices');
export const PageExercice = differer(exercices, 'PageExercice');
export const Notes = differer(notes, 'Notes');
export const EditeurNote = differer(notes, 'EditeurNote');
export const PageCorrection = differer(() => import('./pages/Correction'), 'PageCorrection');
export const Documents = differer(() => import('./pages/Documents'), 'Documents');
export const Lecteur = differer(() => import('./pages/Lecteur'), 'Lecteur');
export const Examens = differer(() => import('./pages/Examens'), 'Examens');
export const MesErreurs = differer(() => import('./pages/Erreurs'), 'MesErreurs');
export const MaProgression = differer(() => import('./pages/Progression'), 'MaProgression');
export const Favoris = differer(() => import('./pages/Favoris'), 'Favoris');
export const Parametres = differer(() => import('./pages/Parametres'), 'Parametres');
export const Aide = differer(() => import('./pages/Aide'), 'Aide');

/** Prépare les autres pages une fois l'accueil affiché : elles s'ouvrent ensuite sans attente, même si la connexion se coupe. */
export function preparerPages() {
  const suivante = (i: number) => {
    if (i < chargeurs.length) void chargeurs[i]!().catch(() => {}).then(() => setTimeout(suivante, 50, i + 1));
  };
  setTimeout(suivante, 1500, 0);
}
