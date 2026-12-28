/**
 * Aide préparée à l'avance, sans IA. Elle connaît l'énoncé, la consigne et ce qui se trouve sur les feuilles,
 * mais ne dit jamais si une réponse est juste et ne donne jamais la réponse de l'exercice en cours.
 */
import type { Bloc } from '../../contenu/types';
import { contientTravail } from '../bureau/contenu';
import type { ContenuBureau } from '../bureau/types';
import { euros } from '../montants';
import { compteDe, RUBRIQUES } from './comptabilite';
import { genererExercice } from './generation';
import { MODELES } from './modeles';
import type { Exercice, OperationComptable, Resolution, Travail } from './types';

const ETAPES: Record<Travail, { types: string[]; nom: string; conseil: string }> = {
  journal: { types: ['journal'], nom: 'le livre-journal', conseil: "Prends la première opération que tu n'as pas encore traitée. Ne pense qu'à une question : qu'est-ce que l'entreprise reçoit, et en échange de quoi ?" },
  comptes: { types: ['compteT', 'fiche'], nom: 'les comptes', conseil: "Ouvre d'abord un compte par poste de la situation de départ, puis avance opération par opération." },
  bilan: { types: ['bilan'], nom: 'le bilan', conseil: "Trace deux colonnes et écris d'abord les titres des rubriques. Place ensuite les éléments un par un." },
};

/** Point de départ concret quand l'étudiant est bloqué, d'après ce qu'il a déjà posé sur ses feuilles. */
export function debloquer({ resolution }: Exercice, { elements }: ContenuBureau): string[] {
  const actifs = elements.filter((e) => !e.brouillon && contientTravail(e));
  const conseils: string[] = [];
  if (resolution.questions.length > 0) {
    const reponses = elements.find((e) => e.type === 'reponses');
    const vides = resolution.questions.filter((q) => !(reponses?.type === 'reponses' && reponses.valeurs[q.id]?.trim()));
    if (vides[0]) conseils.push(`Il reste ${vides.length === 1 ? 'une case vide' : `${vides.length} cases vides`} dans le tableau de réponses. Tu peux reprendre à « ${vides[0].intitule} ».`);
  }
  const commences = resolution.travaux.filter((t) => actifs.some((e) => ETAPES[t].types.includes(e.type)));
  const suivant = resolution.travaux.find((t) => !commences.includes(t));
  if (commences.length > 0) conseils.push(`Tu as déjà commencé ${commences.map((t) => ETAPES[t].nom).join(' et ')}.`);
  const etape = suivant ?? commences.at(-1);
  if (etape) conseils.push(suivant && commences.length > 0 ? `L'étape suivante demandée est ${ETAPES[etape].nom}. ${ETAPES[etape].conseil}` : ETAPES[etape].conseil);
  if (conseils.length === 0) conseils.push("Toutes les cases sont remplies. Relis l'énoncé une dernière fois avant de valider.");
  return conseils;
}

/** Cas voisin entièrement expliqué, avec d'autres données. `null` si aucun modèle ne convient. */
export function exempleDifferent(exercice: Exercice): Bloc[] | null {
  const { resolution } = exercice;
  const souhaite = resolution.travaux[0];
  const modele = MODELES.map((m) => ({ m, communs: m.competences.filter((c) => exercice.competences.includes(c)).length }))
    .filter(({ m, communs }) => communs > 0 && (m.id === exercice.famille || m.categorie === 'cible'))
    .sort((a, b) => Number(b.m.id === exercice.famille) - Number(a.m.id === exercice.famille) || b.communs - a.communs)[0]?.m;
  if (!modele) return null;
  const { resolution: autre } = genererExercice(modele, modele.difficultes[0]!);
  const operation = autre.operations.find((o) => !resolution.operations.some((x) => x.id === o.id)) ?? autre.operations[0];
  if (operation && souhaite !== 'bilan') return ecritureExpliquee(autre, operation);
  const question = autre.questions.find((q) => !resolution.questions.some((x) => x.id === q.id)) ?? autre.questions[0];
  if (question) {
    const reponse = typeof question.attendu === 'number' ? euros(question.attendu) : question.attendu.join(' ou ');
    return [
      { type: 'texte', texte: `**Autre cas :** ${question.intitule}` },
      { type: 'texte', texte: `**Réponse :** ${reponse}` },
      { type: 'texte', texte: question.explication },
    ];
  }
  const connus = new Set(resolution.comptes.map((c) => c.cle));
  const poste = autre.comptes.find((c) => c.rubrique && !connus.has(c.cle)) ?? autre.comptes.find((c) => c.rubrique);
  if (!poste) return null;
  return [
    { type: 'texte', texte: `**Autre cas :** où se place « ${poste.intitule} » dans un bilan ?` },
    { type: 'texte', texte: `**Réponse :** ${RUBRIQUES[poste.rubrique!].intitule}` },
    { type: 'texte', texte: poste.explication },
  ];
}

function ecritureExpliquee(resolution: Resolution, operation: OperationComptable): Bloc[] {
  return [
    { type: 'texte', texte: `**Autre cas :** ${operation.enonce}` },
    {
      type: 'liste',
      elements: operation.lignes.map((l) => {
        const compte = compteDe(resolution, l.cle);
        return `**${l.sens === 'D' ? 'Débit' : 'Crédit'}** ${compte.numeros[0] ?? ''} ${compte.intitule} : ${euros(l.montant)}`;
      }),
    },
    { type: 'texte', texte: operation.explication },
  ];
}

/** Exercice réduit à l'élément mal compris, pour ne refaire que lui. `null` si l'erreur porte sur l'ensemble. */
export function reduireA(exercice: Exercice, cleErreur: string): Exercice | null {
  const [partie, id] = [cleErreur.slice(0, cleErreur.indexOf(':')), cleErreur.slice(cleErreur.indexOf(':') + 1)];
  const vide: Resolution = { ...exercice.resolution, ouverture: [], operations: [], questions: [], intrus: [], travaux: [], aCalculer: undefined, competenceSolde: undefined, competencesBilan: undefined };
  const commun = { ...exercice, id: `${exercice.id.split('~')[0]}~${cleErreur}`, duree: 5 };
  const question = partie === 'reponse' ? exercice.resolution.questions.find((q) => q.id === id) : undefined;
  if (question) {
    // Un total se recalcule depuis l'énoncé complet, qui reste donc affiché.
    return {
      ...commun,
      titre: `${exercice.titre} : ${question.intitule}`,
      competences: [question.competence],
      resolution: { ...vide, questions: [{ ...question, formule: undefined }] },
      enonce: [...exercice.enonce, { type: 'texte', texte: `**Réponds seulement à :** ${question.intitule}` }],
    };
  }
  const operation = partie === 'journal' || partie === 'comptes' ? exercice.resolution.operations.find((o) => o.id === id) : undefined;
  if (!operation) return null;
  const journal = partie === 'journal';
  return {
    ...commun,
    titre: `${exercice.titre} : ${operation.libelle}`,
    competences: [operation.competence],
    resolution: { ...vide, comptes: exercice.resolution.comptes, operations: [operation], travaux: [partie as Travail] },
    consigne: journal ? 'Passe uniquement cette écriture au livre-journal.' : 'Inscris uniquement cette opération dans des comptes en T.',
    enonce: [
      { type: 'texte', texte: `**(${operation.numero})** ${operation.date} : ${operation.enonce}` },
      { type: 'texte', texte: journal ? "**Travail demandé :** passe l'écriture au livre-journal." : "**Travail demandé :** inscris l'opération dans les comptes en T concernés. L'ouverture et les soldes ne sont pas demandés." },
    ],
  };
}
