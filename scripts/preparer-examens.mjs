/**
 * Prépare la bibliothèque d'examens publiée avec le site : `node scripts/preparer-examens.mjs`.
 * Les tirages sont fixes. Le résultat est écrit dans le contenu, relu, puis contrôlé par les tests :
 * le site n'en crée aucun au moment où l'étudiant commence.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { runnerImport } from 'vite';

const { module } = await runnerImport('./src/metier/exercices/generation.ts');
const { module: catalogue } = await runnerImport('./src/metier/exercices/modeles.ts');
const { combinerExercices, genererExercice, verifierExercice } = module;
const seul = (modele, difficulte, graine) => genererExercice(catalogue.modeleDe(modele), difficulte, graine);

const EXAMENS = [
  {
    id: 'examen-bilan-1',
    titre: 'Interrogation : le bilan',
    description: 'Classer des éléments, retrouver le capital et présenter un bilan complet.',
    type: 'interrogation',
    autorisations: { plan: false, calculatrice: true },
    exercice: () => combinerExercices(['bilan-classer', 'bilan-construire'], 3, 41_207),
  },
  {
    id: 'examen-comptes-1',
    titre: 'Interrogation : les comptes en T',
    description: "Déterminer des soldes, puis ouvrir et mouvementer les comptes d'une entreprise.",
    type: 'interrogation',
    autorisations: { plan: false, calculatrice: true },
    exercice: () => combinerExercices(['comptes-solde', 'comptes-enregistrer'], 3, 52_913),
  },
  {
    id: 'examen-journal-1',
    titre: 'Interrogation : le livre-journal',
    description: 'Passer les écritures du mois, avec les charges, les produits et les numéros de comptes.',
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('journal-passer', 4, 63_418),
  },
  {
    id: 'examen-journal-sans-pcmn',
    titre: 'Interrogation : journal et grand livre, sans plan comptable',
    description: 'Passer les écritures de mémoire, puis les reporter dans les comptes.',
    type: 'interrogation',
    autorisations: { plan: false, calculatrice: true },
    exercice: () => seul('journal-grand-livre', 3, 70_225),
  },
  {
    id: 'examen-synthese-1',
    titre: 'Synthèse : du bilan initial au bilan final',
    description: 'Un mois complet : journal, grand livre, soldes et bilan final avec le résultat.',
    type: 'synthese',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('cycle-complet', 5, 81_336),
  },
  {
    id: 'examen-synthese-2',
    titre: 'Synthèse : le mois de janvier à partir des documents',
    description: "Une balance, des factures et un extrait de compte, jusqu'au bilan final.",
    type: 'synthese',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('synthese-documents', 5, 92_447),
  },
  {
    id: 'examen-blanc-1',
    titre: 'Examen blanc 1',
    description: "Une partie sur le classement au bilan, puis une grande synthèse à partir de documents. Il porte sur le bilan, les comptes et le livre-journal.",
    type: 'blanc',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['bilan-classer', 'synthese-documents'], 5, 103_558),
  },
  {
    id: 'examen-blanc-2',
    titre: 'Examen blanc 2',
    description: "Des soldes à déterminer, puis un mois complet à partir de documents. Il porte sur le bilan, les comptes et le livre-journal.",
    type: 'blanc',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['comptes-solde', 'synthese-documents'], 5, 114_669),
  },
  {
    id: 'examen-tva-1',
    titre: "Interrogation : la TVA",
    description: "Calculer une facture avec remise et escompte, passer les écritures et trouver le solde de la période.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['tva-calculer', 'tva-journal', 'tva-periode'], 3, 125_771),
  },
  {
    id: 'examen-salaires-1',
    titre: "Interrogation : les salaires",
    description: "Passer du brut au net, puis enregistrer les salaires et leurs paiements.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['salaire-calculer', 'salaire-journal'], 3, 136_882),
  },
  {
    id: 'examen-fin-exercice-1',
    titre: "Interrogation : la fin d'exercice",
    description: "Calculer un amortissement, puis passer les écritures d'amortissement et de stocks.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['amortissement-calculer', 'fin-exercice-journal'], 3, 147_993),
  },
  {
    id: 'examen-synthese-3',
    titre: "Synthèse : un mois avec TVA et salaires",
    description: "Achats, ventes, salaires et paiements dans un même journal, puis le solde de TVA.",
    type: 'synthese',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('mois-tva-salaires', 4, 159_104),
  },
];

const EXAMENS_B2 = [
  {
    id: 'examen-b2-cession',
    titre: "Interrogation : vendre un bien",
    description: "Calculer une plus-value ou une moins-value et passer les écritures.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('b2-cession', 3, 210_215),
  },
  {
    id: 'examen-b2-regularisation',
    titre: "Interrogation : les comptes de régularisation",
    description: "Choisir les comptes, calculer les parts et passer les écritures.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['b2-regularisation-choisir', 'b2-regularisation-journal'], 3, 221_326),
  },
  {
    id: 'examen-b2-creances',
    titre: "Interrogation : les créances douteuses",
    description: "Transfert, perte probable, perte certaine et reprise.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('b2-creances-douteuses', 3, 232_437),
  },
  {
    id: 'examen-b2-affectation',
    titre: "Interrogation : l'affectation du résultat",
    description: "Répartir un bénéfice et passer les écritures.",
    type: 'interrogation',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('b2-affecter-resultat', 3, 243_548),
  },
  {
    id: 'examen-b2-inventaire',
    titre: "Synthèse : le dossier d'inventaire",
    description: "Neuf écritures de fin d'exercice, dans le désordre.",
    type: 'synthese',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => seul('b2-inventaire', 5, 254_659),
  },
  {
    id: 'examen-b2-blanc-1',
    titre: "Examen blanc B2",
    description: "Des régularisations à choisir, puis un dossier d'inventaire complet.",
    type: 'blanc',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['b2-regularisation-choisir', 'b2-inventaire'], 5, 265_770),
  },
];

const FICHIER = 'src/contenus/komptpas-b1.json';
const paquet = JSON.parse(readFileSync(FICHIER, 'utf8'));
const preparer = (examens) => examens.map(({ exercice: creer, ...examen }, i) => {
  const e = creer();
  const defauts = verifierExercice(e);
  if (defauts.length > 0) throw new Error(`${examen.id} : ${defauts.join(', ')}`);
  return {
    ...examen,
    numero: String(i + 1),
    origine: 'komptpas',
    chapitreIds: e.chapitreIds,
    competences: e.competences,
    enonce: e.enonce,
    ...(e.annexes?.length ? { annexes: e.annexes } : {}),
    resolution: { difficulte: e.difficulte, duree: e.duree, consigne: e.consigne, methode: e.methode, solution: e.resolution },
  };
});
const matieres = [['b1', EXAMENS], ['b2', EXAMENS_B2]].map(([niveau, examens]) => {
  const matiere = paquet.matieres.find((m) => m.id === `comptabilite-generale-${niveau}`);
  matiere.examens = preparer(examens);
  return matiere;
});
writeFileSync(FICHIER, `${JSON.stringify(paquet, null, 2)}\n`);
for (const e of matieres.flatMap((m) => m.examens)) console.log(`${e.id} : ${e.resolution.solution.operations.length} opérations, ${e.resolution.solution.questions.length} questions, ${e.annexes?.length ?? 0} annexes, ${e.resolution.duree} min`);
