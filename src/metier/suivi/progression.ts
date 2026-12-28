/** Résultats observés dans les exercices et suggestions. Ils éclairent l'auto-évaluation sans jamais la remplacer. */
import type { Matiere, Notion } from '../../contenu/types';
import type { AutoEvaluation, CorrectionEnregistree, ErreurEtudiant, Tentative } from '../../donnees/modeles';
import type { Exercice, Modele } from '../exercices/types';

function grouper<T>(liste: T[], cle: (element: T) => string) {
  const groupes = new Map<string, T[]>();
  for (const element of liste) groupes.set(cle(element), [...(groupes.get(cle(element)) ?? []), element]);
  return groupes;
}

export interface Resultat {
  justes: number;
  total: number;
  essais: number;
  /** Au moins un de ces essais a été fait avec une aide. */
  avecAide: boolean;
}
const ESSAIS_RETENUS = 3;

/** Résultat des derniers essais terminés de chaque compétence. */
export function resultatsParCompetence(tentatives: Tentative[], corrections: Map<string, CorrectionEnregistree>) {
  const resultats = new Map<string, Resultat>();
  const recentes = tentatives.filter((t) => t.termineeLe && t.exercice).sort((a, b) => b.termineeLe!.localeCompare(a.termineeLe!));
  for (const tentative of recentes) {
    const parCompetence = grouper(
      (corrections.get(tentative.id)?.points ?? []).filter((p) => p.etat === 'juste' || p.etat === 'faux'),
      (p) => p.competence,
    );
    for (const [competence, points] of parCompetence) {
      const r = resultats.get(competence) ?? { justes: 0, total: 0, essais: 0, avecAide: false };
      if (r.essais >= ESSAIS_RETENUS) continue;
      resultats.set(competence, {
        justes: r.justes + points.filter((p) => p.etat === 'juste').length,
        total: r.total + points.length,
        essais: r.essais + 1,
        avecAide: r.avecAide || tentative.aides.length > 0,
      });
    }
  }
  return resultats;
}

export function resultatDeNotion(notion: Notion, resultats: Map<string, Resultat>): Resultat | undefined {
  const lies = notion.competences.map((c) => resultats.get(c.id)).filter((r) => r !== undefined);
  if (lies.length === 0) return undefined;
  return {
    justes: lies.reduce((t, r) => t + r.justes, 0),
    total: lies.reduce((t, r) => t + r.total, 0),
    essais: Math.max(...lies.map((r) => r.essais)),
    avecAide: lies.some((r) => r.avecAide),
  };
}

export interface Suggestion {
  titre: string;
  raison: string;
  /** Page à ouvrir, ou modèle d'exercice à générer. */
  chemin?: string;
  modele?: Modele;
}

export interface Situation {
  matieres: Matiere[];
  modeles: readonly Modele[];
  tentatives: Tentative[];
  erreurs: ErreurEtudiant[];
  evaluations: AutoEvaluation[];
  resultats: Map<string, Resultat>;
  objectif: string[];
  dernierCours?: string;
}

/** Au plus trois idées, de la plus utile à la plus générale. L'étudiant reste libre de les ignorer. */
export function suggerer(s: Situation): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const modelesProposes = new Set<string>();
  const proposer = (suggestion: Suggestion) => {
    if (suggestions.length >= 3) return;
    if (suggestion.modele) {
      if (modelesProposes.has(suggestion.modele.id)) return;
      modelesProposes.add(suggestion.modele.id);
    }
    suggestions.push(suggestion);
  };
  const modelePour = (competences: string[]) =>
    s.modeles.filter((m) => m.competences.some((c) => competences.includes(c))).sort((a, b) => a.competences.length - b.competences.length)[0];

  const aCorriger = s.erreurs.filter((e) => e.etat === 'aCorriger' && e.constat);
  const frequentes = [...grouper(aCorriger, (e) => e.constat.competence)].sort((a, b) => b[1].length - a[1].length);
  if (frequentes[0]) {
    const [competence, liste] = frequentes[0];
    proposer({
      titre: liste.length === 1 ? `Corriger ton erreur : ${liste[0]!.constat.element}` : `Corriger ${liste.length} erreurs sur la même compétence`,
      raison: 'Cette difficulté attend encore une correction.',
      chemin: `/erreurs?competence=${encodeURIComponent(competence)}`,
    });
  }

  const etats = new Map(s.evaluations.map((e) => [e.id, e.etat]));
  const notions = s.matieres.flatMap((m) => m.chapitres.flatMap((c) => c.notions.map((notion) => ({ notion, chapitre: c, matiere: m }))));
  for (const { notion } of notions.filter((n) => etats.get(n.notion.id) === 'aRetravailler')) {
    const modele = modelePour(notion.competences.map((c) => c.id));
    if (modele) proposer({ titre: `T'entraîner : ${modele.titre}`, raison: `Tu as noté « ${notion.titre} » à retravailler.`, modele });
  }
  for (const { notion } of notions) {
    const etat = etats.get(notion.id);
    if (etat !== 'enCours' && etat !== 'penseAvoirCompris') continue;
    const sansPratique = notion.competences.filter((c) => !s.resultats.has(c.id)).map((c) => c.id);
    const modele = sansPratique.length > 0 ? modelePour(sansPratique) : undefined;
    if (modele) proposer({ titre: `Passer à la pratique : ${modele.titre}`, raison: `Tu as étudié « ${notion.titre} », sans l'avoir encore pratiquée.`, modele });
  }
  const chapitres = s.matieres.flatMap((m) => m.chapitres.map((chapitre) => ({ chapitre, matiere: m })));
  const vises = [...s.objectif, ...(s.dernierCours ? [s.dernierCours.split('/')[1]!] : [])];
  for (const id of vises) {
    const trouve = chapitres.find((c) => c.chapitre.id === id);
    if (!trouve) continue;
    const { chapitre, matiere } = trouve;
    const raison = s.objectif.includes(id) ? 'Ce chapitre fait partie de ton objectif.' : "C'est la suite du chapitre que tu lisais.";
    const aEtudier = chapitre.notions.find((n) => !etats.has(n.id) || etats.get(n.id) === 'nonEtudiee');
    const fait = (m: Modele) => s.tentatives.some((t) => t.exercice?.famille === m.id && t.termineeLe);
    const modele = s.modeles.find((m) => m.chapitreIds.includes(id) && !fait(m));
    if (aEtudier) proposer({ titre: `Étudier « ${aEtudier.titre} »`, raison, chemin: `/cours/${matiere.id}/${chapitre.id}?vers=${aEtudier.id}` });
    else if (modele) proposer({ titre: `T'entraîner : ${modele.titre}`, raison, modele });
  }
  return suggestions;
}

export type Statut = 'nouveau' | 'commence' | 'termine';
export function statutDe(exerciceId: string, tentatives: Tentative[]): Statut {
  const essais = tentatives.filter((t) => t.exerciceId === exerciceId);
  if (essais.some((t) => !t.termineeLe)) return 'commence';
  return essais.length > 0 ? 'termine' : 'nouveau';
}

/** Niveau de départ d'une variante plus difficile ; `undefined` si le modèle n'en a pas. */
export const plusDifficile = (exercice: Exercice, modele: Modele | undefined) => modele?.difficultes.find((d) => d > exercice.difficulte);
