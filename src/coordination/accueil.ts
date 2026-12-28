import { lire, lister } from '../donnees/depot';
import type { Activite, AutoEvaluation, ErreurEtudiant, Modification, SuiviSauvegarde, Tentative } from '../donnees/modeles';
import { chargerSuivi } from './exercices';

const JOUR = 24 * 60 * 60 * 1000;
export const NOMBRE_DERNIERS_EXERCICES = 3;

export async function chargerAccueil(profilId: string) {
  const [activite, dernierCours, tentatives, evaluations, erreurs, modification, sauvegarde, suivi] = await Promise.all([
    lire<Activite>('parametres', profilId, 'activite'),
    lire<Activite>('parametres', profilId, 'dernierCours' as 'activite'),
    lister<Tentative>('tentatives', profilId),
    lister<AutoEvaluation>('autoevaluations', profilId),
    lister<ErreurEtudiant>('erreurs', profilId),
    lire<Modification>('parametres', profilId, 'modification'),
    lire<SuiviSauvegarde>('parametres', profilId, 'sauvegarde'),
    chargerSuivi(profilId),
  ]);
  const enCours = suivi.tentatives.find((t) => !t.termineeLe);
  return {
    activite,
    /** Autres reprises possibles, en plus de la dernière activité. */
    aussi: [
      ...(enCours && enCours.id !== activite?.cibleId ? [{ titre: enCours.titre, chemin: `/bureau/${enCours.id}` }] : []),
      ...(dernierCours && dernierCours.cibleId !== activite?.cibleId ? [{ titre: dernierCours.titre, chemin: dernierCours.chemin }] : []),
    ],
    suggestions: suivi.suggestions,
    matieres: suivi.catalogue.matieres,
    corrections: suivi.corrections,
    derniersExercices: derniersTermines(tentatives),
    evaluations,
    erreursACorriger: erreurs.filter((erreur) => erreur.etat === 'aCorriger').length,
    modification,
    sauvegarde,
  };
}

export function derniersTermines<T extends Tentative>(tentatives: T[]): T[] {
  return tentatives
    .filter((tentative) => tentative.termineeLe)
    .sort((a, b) => b.termineeLe!.localeCompare(a.termineeLe!))
    .slice(0, NOMBRE_DERNIERS_EXERCICES);
}

/** Rappelle d'exporter une copie si du travail récent n'existe que dans ce navigateur. */
export function rappelNecessaire(
  { modifieLe, profilCreeLe, sauvegarde }: { modifieLe?: string; profilCreeLe: string; sauvegarde?: SuiviSauvegarde },
  maintenant = Date.now(),
) {
  if (!modifieLe) return false;
  if (sauvegarde?.rappelReporteAu && Date.parse(sauvegarde.rappelReporteAu) > maintenant) return false;
  const { derniereLe } = sauvegarde ?? {};
  if (!derniereLe) return maintenant - Date.parse(profilCreeLe) > 7 * JOUR;
  return modifieLe > derniereLe && maintenant - Date.parse(derniereLe) > 14 * JOUR;
}

export function reporterRappel(maintenant = Date.now()) {
  return new Date(maintenant + 7 * JOUR).toISOString();
}
