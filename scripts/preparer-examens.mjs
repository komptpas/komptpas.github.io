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
    description: "Une partie sur le classement au bilan, puis une grande synthèse à partir de documents. Il réunit les trois chapitres disponibles.",
    type: 'blanc',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['bilan-classer', 'synthese-documents'], 5, 103_558),
  },
  {
    id: 'examen-blanc-2',
    titre: 'Examen blanc 2',
    description: "Des soldes à déterminer, puis un mois complet à partir de documents. Il réunit les trois chapitres disponibles.",
    type: 'blanc',
    autorisations: { plan: true, calculatrice: true },
    exercice: () => combinerExercices(['comptes-solde', 'synthese-documents'], 5, 114_669),
  },
];

const FICHIER = 'src/contenus/komptpas-b1.json';
const paquet = JSON.parse(readFileSync(FICHIER, 'utf8'));
const matiere = paquet.matieres.find((m) => m.id === 'comptabilite-generale-b1');
matiere.examens = EXAMENS.map(({ exercice: creer, ...examen }, i) => {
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
paquet.revision = Math.max(paquet.revision, 3);
writeFileSync(FICHIER, `${JSON.stringify(paquet, null, 2)}\n`);
for (const e of matiere.examens) console.log(`${e.id} : ${e.resolution.solution.operations.length} opérations, ${e.resolution.solution.questions.length} questions, ${e.annexes?.length ?? 0} annexes, ${e.resolution.duree} min`);
