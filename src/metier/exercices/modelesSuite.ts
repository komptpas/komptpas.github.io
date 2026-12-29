/** Modèles des chapitres suivants : TVA, personnel et fin d'exercice en B1 ; inventaire et affectation en B2. */
import { ecrireMontant } from '../montants';
import { blocOperations, deEntreprise, ENTREPRISES, euros, liste, maj, METHODE_ECRITURE, renumeroter, texte, VIDE } from './outils';
import { postes, type ClePoste } from './postes';
import type { Alea, ContenuGenere, Difficulte, LigneEcriture, Modele, OperationComptable, Question, Sens } from './types';

const B1 = { version: 1, niveau: 'B1', matiereId: 'comptabilite-generale-b1' } as const;
const B2 = { version: 1, niveau: 'B2', matiereId: 'comptabilite-generale-b2' } as const;

type Lignes = [ClePoste, Sens, number][];
type Fabrique = (alea: Alea, difficulte: Difficulte) => OperationComptable;
const operation = (id: string, competence: string, libelle: string, enonce: string, lignes: Lignes, explication: string, date = '31/12'): OperationComptable => ({
  id,
  numero: '',
  date,
  libelle,
  enonce,
  lignes: lignes.map(([cle, sens, montant]): LigneEcriture => ({ cle, sens, montant })),
  explication,
  competence,
});
const comptesDes = (operations: OperationComptable[]) => postes(...([...new Set(operations.flatMap((o) => o.lignes.map((l) => l.cle)))] as ClePoste[]));
const pour = (montant: number, taux: number) => Math.round((montant * taux) / 100);
const arrondi = (montant: number) => ecrireMontant(montant);
const taux = (t: number) => `${String(t).replace('.', ',')} %`;

/** Exercice fait d'écritures à passer au journal, avec ou sans questions de calcul. */
function auJournal(alea: Alea, intro: (entreprise: string) => string, operations: OperationComptable[], suite: { methode: string[]; consigne?: string; questions?: Question[]; notes?: string[]; duree?: number }): ContenuGenere {
  const numerotees = renumeroter(operations);
  const questions = suite.questions ?? [];
  return {
    enonce: [
      texte(intro(alea.choisir(ENTREPRISES).nom)),
      blocOperations(numerotees),
      ...(suite.notes ?? []).map(texte),
      texte(`**Travail demandé :** ${questions.length > 0 ? 'complète le tableau de réponses, puis passe' : 'passe'} les écritures au livre-journal, avec le numéro et le nom des comptes.`),
    ],
    consigne: suite.consigne ?? 'Chaque numéro devient une écriture : le total du débit doit être égal au total du crédit.',
    methode: [...suite.methode, METHODE_ECRITURE[2]!, METHODE_ECRITURE[3]!],
    duree: suite.duree ?? 6 + operations.length * 4 + questions.length * 2,
    competences: [...new Set([...questions.map((q) => q.competence), ...operations.map((o) => o.competence)])],
    resolution: { ...VIDE, comptes: comptesDes(numerotees), operations: numerotees, questions, travaux: ['journal'], numerosExiges: true },
  };
}
const dater = (operations: OperationComptable[], alea: Alea, mois = '03') => {
  let jour = 1;
  return operations.map((o) => ({ ...o, date: `${String((jour += alea.entier(1, 3))).padStart(2, '0')}/${mois}` }));
};

/* ================= B1 : TVA ================= */

const tvaCalculer: Modele = {
  ...B1,
  id: 'tva-calculer',
  courts: true,
  titre: 'Calculer la TVA d’une facture',
  description: 'Trouve le prix hors TVA, la TVA et le total à payer, avec remise et escompte aux niveaux suivants.',
  categorie: 'cible',
  chapitreIds: ['tva'],
  competences: ['tva-calculer'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const t = alea.choisir([6, 12, 21]);
    const base = alea.montant(400, 6000, 50);
    const competence = 'tva-calculer';
    if (difficulte === 1) {
      const [tva, autre] = [pour(base, t), alea.montant(200, 3000, 50)];
      const ttc = autre + pour(autre, 21);
      return {
        enonce: [liste([`Facture A : prix hors TVA de ${euros(base)}, TVA de ${t} %.`, `Facture B : total TVA comprise de ${euros(ttc)}, TVA de 21 %.`])],
        consigne: 'Pour la facture A, tu pars du prix hors TVA. Pour la facture B, tu fais le chemin inverse.',
        methode: ['TVA = prix hors TVA × taux.', 'Total TVA comprise = prix hors TVA + TVA.', 'Pour revenir au prix hors TVA, divise le total par 1 + le taux (par 1,21 si la TVA est de 21 %).'],
        duree: 8,
        resolution: {
          ...VIDE,
          tolerance: 1,
          questions: [
            { id: 'tva-a', intitule: 'Facture A : montant de la TVA', attendu: tva, competence, explication: `${arrondi(base)} × ${t} % = ${euros(tva)}.` },
            { id: 'total-a', intitule: 'Facture A : total TVA comprise', attendu: base + tva, competence, donnee: base, formule: [{ question: 'tva-a', signe: 1 }], explication: `${arrondi(base)} + ${arrondi(tva)} = ${euros(base + tva)}.` },
            { id: 'base-b', intitule: 'Facture B : prix hors TVA', attendu: autre, competence, explication: `Le total vaut 121 % du prix hors TVA : ${arrondi(ttc)} ÷ 1,21 = ${euros(autre)}.` },
            { id: 'tva-b', intitule: 'Facture B : montant de la TVA', attendu: ttc - autre, competence, donnee: ttc, formule: [{ question: 'base-b', signe: -1 }], explication: `${arrondi(ttc)} − ${arrondi(autre)} = ${euros(ttc - autre)}.` },
          ],
        },
      };
    }
    const remise = alea.choisir([5, 10, 20]);
    const escompte = difficulte === 3 ? alea.choisir([2, 3]) : 0;
    const port = difficulte === 3 ? alea.montant(40, 160, 10) : 0;
    const net = base - pour(base, remise) + port;
    const montantEscompte = pour(net, escompte);
    const tva = pour(net - montantEscompte, t);
    return {
      enonce: [
        texte(`${maj(alea.choisir(ENTREPRISES).nom)} envoie cette facture à un client :`),
        liste([`marchandises : ${euros(base)} hors TVA`, `remise de ${remise} % sur les marchandises`, ...(port ? [`transport : ${euros(port)} hors TVA, au même taux de TVA`] : []), `TVA : ${t} %`, ...(escompte ? [`escompte de ${escompte} % sur le total hors TVA si le client paie dans les 8 jours`] : [])]),
        ...(escompte ? [texte("La TVA se calcule sur le montant hors TVA diminué de l'escompte possible, même si le client n'en profite pas.")] : []),
      ],
      consigne: "Avance dans l'ordre de la facture : la réduction, le montant hors TVA, la TVA, puis le total.",
      methode: [
        'Calcule la remise sur les marchandises et retire-la.',
        ...(escompte ? ["Ajoute le transport : tu obtiens le montant hors TVA. L'escompte se calcule sur ce montant.", "Retire l'escompte seulement pour calculer la TVA."] : []),
        "Calcule la TVA, puis ajoute-la au montant hors TVA.",
      ],
      duree: 10 + difficulte * 2,
      resolution: {
        ...VIDE,
        tolerance: 1,
        questions: [
          { id: 'remise', intitule: 'Montant de la remise', attendu: pour(base, remise), competence, explication: `${arrondi(base)} × ${remise} % = ${euros(pour(base, remise))}.` },
          { id: 'net', intitule: 'Montant hors TVA après remise' + (port ? ', transport compris' : ''), attendu: net, competence, donnee: base + port, formule: [{ question: 'remise', signe: -1 }], explication: `${arrondi(base)} − ${arrondi(pour(base, remise))}${port ? ` + ${arrondi(port)}` : ''} = ${euros(net)}.` },
          ...(escompte ? [{ id: 'escompte', intitule: "Montant de l'escompte possible", attendu: montantEscompte, competence, explication: `${arrondi(net)} × ${escompte} % = ${euros(montantEscompte)}.` }] : []),
          { id: 'tva', intitule: 'Montant de la TVA', attendu: tva, competence, explication: escompte ? `(${arrondi(net)} − ${arrondi(montantEscompte)}) × ${t} % = ${euros(tva)}.` : `${arrondi(net)} × ${t} % = ${euros(tva)}.` },
          { id: 'total', intitule: escompte ? "Total à payer sans profiter de l'escompte" : 'Total à payer', attendu: net + tva, competence, formule: [{ question: 'net', signe: 1 }, { question: 'tva', signe: 1 }], explication: `${arrondi(net)} + ${arrondi(tva)} = ${euros(net + tva)}.` },
          ...(escompte ? [{ id: 'comptant', intitule: "Total à payer en profitant de l'escompte", attendu: net + tva - montantEscompte, competence, formule: [{ question: 'total', signe: 1 as const }, { question: 'escompte', signe: -1 as const }], explication: `${arrondi(net + tva)} − ${arrondi(montantEscompte)} = ${euros(net + tva - montantEscompte)}.` }] : []),
        ],
      },
    };
  },
};

const TVA = 'tva-ecritures';
const achat = (id: string, cle: ClePoste, quoi: string, fourchette: [number, number, number], explication: string, t = 21): Fabrique => (alea) => {
  const base = alea.montant(...fourchette);
  return operation(id, TVA, `Achat : ${quoi}`, `Facture reçue : ${quoi}, ${euros(base)} hors TVA, TVA ${t} %. Payable à 30 jours.`, [[cle, 'D', base], ['tvaRecuperer', 'D', pour(base, t)], ['fournisseurs', 'C', base + pour(base, t)]], explication);
};
const TAUX_ACHAT = "La TVA est récupérable : elle va au débit de 411, pas dans la charge. La dette envers le fournisseur comprend la TVA.";
const OPERATIONS_TVA: { min: Difficulte; faire: Fabrique }[] = [
  { min: 1, faire: achat('achat-marchandises', 'achats', 'marchandises à revendre', [800, 6000, 50], `Les marchandises vont en 604, hors TVA. ${TAUX_ACHAT}`) },
  {
    min: 1,
    faire: (alea) => {
      const base = alea.montant(1200, 9000, 50);
      return operation('vente-credit', TVA, 'Vente à crédit', `Facture envoyée à un client : marchandises, ${euros(base)} hors TVA, TVA 21 %. Payable à 30 jours.`, [['clients', 'D', base + pour(base, 21)], ['prestations', 'C', base], ['tvaPayer', 'C', pour(base, 21)]], "Le client doit le total TVA comprise, au débit. La vente est un produit hors TVA. La TVA reçue est due à l'État : crédit de 451.");
    },
  },
  { min: 1, faire: achat('achat-service', 'services', 'publicité dans un journal local', [150, 1200, 10], `Un service est une charge du groupe 61, hors TVA. ${TAUX_ACHAT}`) },
  { min: 2, faire: achat('achat-mobilier', 'mobilier', 'bureaux et armoires pour le secrétariat', [900, 7000, 50], `Le mobilier sert plusieurs années : c'est un investissement du groupe 24, pas une charge. ${TAUX_ACHAT}`) },
  {
    min: 2,
    faire: (alea) => {
      const base = alea.montant(300, 1800, 10);
      return operation('vente-caisse', TVA, 'Vente au comptant', `Vente de marchandises encaissée en espèces : ${euros(base + pour(base, 21))}, TVA de 21 % comprise.`, [['caisse', 'D', base + pour(base, 21)], ['prestations', 'C', base], ['tvaPayer', 'C', pour(base, 21)]], `Le prix comprend la TVA : ${arrondi(base + pour(base, 21))} ÷ 1,21 = ${arrondi(base)}. La caisse reçoit tout, mais seul le prix hors TVA est un produit.`);
    },
  },
  { min: 2, faire: achat('achat-6', 'achats', 'livres à revendre', [300, 2500, 50], `Le taux est de 6 %, mais l'écriture reste la même. ${TAUX_ACHAT}`, 6) },
  {
    min: 1,
    faire: (alea) => {
      const m = alea.montant(500, 3500, 10);
      return operation('paiement-fournisseur', TVA, "Paiement d'un fournisseur", `Virement à un fournisseur pour une facture déjà enregistrée : ${euros(m)}, TVA comprise.`, [['fournisseurs', 'D', m], ['banque', 'C', m]], "La TVA a déjà été inscrite avec la facture : au paiement, seule la dette disparaît et la banque diminue.");
    },
  },
  {
    min: 3,
    faire: (alea) => {
      const m = alea.montant(600, 4200, 10);
      return operation('client-banque', TVA, "Paiement d'un client", `Virement reçu d'un client pour une facture déjà enregistrée : ${euros(m)}, TVA comprise.`, [['banque', 'D', m], ['clients', 'C', m]], "Le produit et la TVA ont déjà été inscrits avec la facture : au paiement, la créance disparaît simplement.");
    },
  },
];
const METHODE_TVA = [
  "Sépare d'abord le prix hors TVA et la TVA. Si le montant est « TVA comprise », divise-le par 1 + le taux.",
  "Sur un achat, la TVA est à récupérer (411). Sur une vente, elle est à payer (451).",
  'La créance du client et la dette envers le fournisseur comprennent toujours la TVA.',
];
const tvaJournal: Modele = {
  ...B1,
  id: 'tva-journal',
  titre: 'Passer des achats et des ventes avec TVA',
  description: 'Enregistre des factures et des paiements au journal, avec la TVA à récupérer et à payer.',
  categorie: 'cible',
  chapitreIds: ['tva', 'livre-journal'],
  competences: [TVA],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const operations = dater(alea.melanger(OPERATIONS_TVA.filter((o) => o.min <= difficulte)).slice(0, 2 + difficulte * 2).map((o) => o.faire(alea, difficulte)), alea);
    return auJournal(alea, (e) => `Voici les opérations ${deEntreprise(e)} en mars :`, operations, { methode: METHODE_TVA });
  },
};

const SENS_TVA = ["À payer à l'État", "À récupérer auprès de l'État"] as const;
/** Solde de TVA d'une période, avec les grilles de la déclaration. */
function questionsSoldeTva(due: number, deductible: number, grilles: boolean): Question[] {
  const competence = 'tva-solde';
  const aPayer = due > deductible;
  return [
    { id: 'tva-due', intitule: `TVA due sur les ventes${grilles ? ' (grille 54)' : ''}`, attendu: due, competence, explication: `On additionne la TVA de toutes les ventes : ${euros(due)}.` },
    { id: 'tva-deductible', intitule: `TVA déductible sur les achats${grilles ? ' (grille 59)' : ''}`, attendu: deductible, competence, explication: `On additionne la TVA de tous les achats, investissements compris : ${euros(deductible)}.` },
    { id: 'tva-solde', intitule: 'Montant du solde', attendu: Math.abs(due - deductible), competence, formule: aPayer ? [{ question: 'tva-due', signe: 1 }, { question: 'tva-deductible', signe: -1 }] : [{ question: 'tva-deductible', signe: 1 }, { question: 'tva-due', signe: -1 }], explication: `La différence entre ${arrondi(due)} et ${arrondi(deductible)} est de ${euros(Math.abs(due - deductible))}.` },
    { id: 'tva-sens', intitule: 'Sens du solde', choix: [...SENS_TVA], attendu: [SENS_TVA[aPayer ? 0 : 1]], competence, explication: aPayer ? "La TVA reçue des clients dépasse la TVA payée aux fournisseurs : l'entreprise verse la différence." : "La TVA payée aux fournisseurs dépasse la TVA reçue des clients : l'État doit la différence." },
    ...(grilles ? [{ id: 'tva-grille', intitule: 'Grille où ce solde se place', choix: ['Grille 71', 'Grille 72'], attendu: [aPayer ? 'Grille 71' : 'Grille 72'], competence, explication: "La grille 71 reçoit la somme due à l'État, la grille 72 la somme due par l'État." }] : []),
  ];
}
const tvaPeriode: Modele = {
  ...B1,
  id: 'tva-periode',
  courts: true,
  titre: 'Calculer la TVA d’une période',
  description: 'Réunis la TVA des ventes et des achats, puis trouve ce que l’entreprise doit ou récupère.',
  categorie: 'cible',
  chapitreIds: ['declaration-tva'],
  competences: ['tva-solde'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const ventes = Array.from({ length: difficulte }, () => ({ base: alea.montant(2000, 12_000, 100), t: difficulte > 1 ? alea.choisir([6, 21]) : 21 }));
    const NATURES_ACHAT = ['Achats de marchandises', 'Services et biens divers', "Achat d'une machine"];
    const achats = Array.from({ length: Math.min(3, difficulte + 1) }, (_, i) => ({ nature: NATURES_ACHAT[i]!, base: alea.montant(i === 2 ? 4000 : 500, i === 2 ? 16_000 : 7000, 100), t: 21 }));
    const [due, deductible] = [ventes, achats].map((l) => l.reduce((s, x) => s + pour(x.base, x.t), 0)) as [number, number];
    if (due === deductible) throw new Error('Solde nul');
    return {
      enonce: [
        { type: 'tableau', legende: `Trimestre ${deEntreprise(alea.choisir(ENTREPRISES).nom)}`, entetes: ['Opération', 'Montant hors TVA (€)', 'Taux'], lignes: [...ventes.map((v, i) => [`Ventes${ventes.length > 1 ? `, série ${i + 1}` : ''}`, ecrireMontant(v.base), `${v.t} %`]), ...achats.map((a) => [a.nature, ecrireMontant(a.base), `${a.t} %`])] },
        texte("Toute la TVA payée sur les achats est déductible. Il n'y a ni note de crédit, ni opération avec l'étranger."),
      ],
      consigne: "Calcule d'abord la TVA de chaque ligne. Additionne ensuite les ventes d'un côté, les achats de l'autre, puis compare.",
      methode: ['TVA d’une ligne = montant hors TVA × taux.', "La TVA des ventes est due à l'État ; celle des achats se déduit.", 'Si la TVA due est la plus grande, l’entreprise paie la différence. Sinon, elle la récupère.'],
      duree: 6 + difficulte * 4,
      resolution: { ...VIDE, tolerance: 1, questions: questionsSoldeTva(due, deductible, difficulte > 1) },
    };
  },
};

/* ================= B1 : personnel ================= */

const ONSS = 13.07;
const PATRONAL = 25;
const salaireCalculer: Modele = {
  ...B1,
  id: 'salaire-calculer',
  courts: true,
  titre: 'Du salaire brut au salaire net',
  description: "Calcule l'ONSS, le salaire imposable, le net à payer, puis le coût pour l'employeur.",
  categorie: 'cible',
  chapitreIds: ['personnel'],
  competences: ['salaire-calculer'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const ouvrier = difficulte === 3;
    const heures = alea.choisir([152, 160, 164, 168]);
    const horaire = alea.entier(32, 48) * 50;
    const brut = ouvrier ? heures * horaire : alea.montant(2400, 4600, 100);
    const base = ouvrier ? Math.round(brut * 1.08) : brut;
    const personnel = Math.round((base * ONSS) / 100);
    const imposable = brut - personnel;
    const precompte = Math.round((imposable * alea.entier(16, 27)) / 100 / 1000) * 1000;
    const net = imposable - precompte;
    const patronal = pour(base, PATRONAL);
    const competence = 'salaire-calculer';
    const questions: Question[] = [
      ...(ouvrier
        ? [
            { id: 'brut', intitule: 'Salaire brut', attendu: brut, competence, explication: `${heures} h × ${arrondi(horaire)} = ${euros(brut)}.` },
            { id: 'base', intitule: "Base de calcul de l'ONSS", attendu: base, competence, explication: `${arrondi(brut)} × 108 % = ${euros(base)}.` },
          ]
        : []),
      { id: 'onss', intitule: 'ONSS personnelle', attendu: personnel, competence, explication: `${arrondi(base)} × ${taux(ONSS)} = ${euros(personnel)}.` },
      { id: 'imposable', intitule: 'Salaire imposable', attendu: imposable, competence, ...(ouvrier ? { formule: [{ question: 'brut', signe: 1 as const }, { question: 'onss', signe: -1 as const }] } : { donnee: brut, formule: [{ question: 'onss', signe: -1 as const }] }), explication: `Salaire brut − ONSS personnelle = ${arrondi(brut)} − ${arrondi(personnel)} = ${euros(imposable)}.` },
      { id: 'net', intitule: 'Salaire net à payer', attendu: net, competence, donnee: -precompte, formule: [{ question: 'imposable', signe: 1 }], explication: `Salaire imposable − précompte = ${arrondi(imposable)} − ${arrondi(precompte)} = ${euros(net)}.` },
      ...(difficulte > 1
        ? [
            { id: 'patronal', intitule: 'ONSS patronale', attendu: patronal, competence, explication: `${arrondi(base)} × ${PATRONAL} % = ${euros(patronal)}.` },
            { id: 'cout', intitule: "Coût total pour l'employeur", attendu: brut + patronal, competence, ...(ouvrier ? { formule: [{ question: 'brut', signe: 1 as const }, { question: 'patronal', signe: 1 as const }] } : { donnee: brut, formule: [{ question: 'patronal', signe: 1 as const }] }), explication: `Salaire brut + ONSS patronale = ${arrondi(brut)} + ${arrondi(patronal)} = ${euros(brut + patronal)}.` },
          ]
        : []),
    ];
    return {
      enonce: [
        texte(ouvrier ? `Un ouvrier a travaillé ${heures} heures ce mois-ci, à ${euros(horaire)} brut de l'heure.` : `Une employée gagne ${euros(brut)} brut ce mois-ci.`),
        liste([
          `ONSS personnelle : ${taux(ONSS)}${ouvrier ? ' du brut porté à 108 %' : ' du brut'}`,
          `précompte professionnel : ${euros(precompte)}`,
          ...(difficulte > 1 ? [`ONSS patronale, taux choisi pour l'exercice : ${PATRONAL} %${ouvrier ? ' du brut porté à 108 %' : ' du brut'}`] : []),
        ]),
        texte("Arrondis chaque résultat au centime. On ne tient pas compte des autres retenues, ni des réductions."),
      ],
      consigne: "Pars du brut et retire les retenues une par une. Le coût de l'employeur se calcule à part, sans toucher au net.",
      methode: [
        ...(ouvrier ? ["Brut = heures × salaire horaire. Pour un ouvrier, l'ONSS se calcule sur 108 % du brut."] : []),
        "Calcule l'ONSS personnelle et retire-la du brut : tu obtiens le salaire imposable.",
        'Retire le précompte du salaire imposable : tu obtiens le net.',
        ...(difficulte > 1 ? ["L'ONSS patronale s'ajoute au brut : c'est l'employeur qui la paie."] : []),
      ],
      duree: 6 + difficulte * 4,
      resolution: { ...VIDE, tolerance: 2, questions },
    };
  },
};

const SALAIRE = 'salaire-ecritures';
function operationsSalaire(alea: Alea, paiements: number): OperationComptable[] {
  const brut = alea.montant(6000, 24_000, 100);
  const personnel = Math.round((brut * ONSS) / 100);
  const precompte = Math.round((brut * alea.entier(17, 24)) / 100 / 1000) * 1000;
  const [net, patronal] = [brut - personnel - precompte, pour(brut, PATRONAL)];
  return [
    operation('salaires', SALAIRE, 'Salaires du mois', `Salaires du mois. Brut : ${euros(brut)}. ONSS personnelle : ${euros(personnel)}. Précompte professionnel : ${euros(precompte)}. Le net sera versé plus tard.`, [['remunerations', 'D', brut], ['onss', 'C', personnel], ['precompte', 'C', precompte], ['salaires', 'C', net]], `La charge est le brut entier, au débit. Il se partage en trois dettes : l'ONSS, l'État et les travailleurs. Net : ${arrondi(brut)} − ${arrondi(personnel)} − ${arrondi(precompte)} = ${arrondi(net)}.`),
    operation('onss-patronale', SALAIRE, 'ONSS patronale', `Cotisation patronale à l'ONSS : ${euros(patronal)}.`, [['patronales', 'D', patronal], ['onss', 'C', patronal]], "Cette charge s'ajoute au brut, au débit. Elle est due à l'ONSS, au crédit."),
    operation('paiement-net', SALAIRE, 'Paiement des salaires', 'Virement des salaires nets de l’opération « Salaires du mois ».', [['salaires', 'D', net], ['banque', 'C', net]], "La dette envers les travailleurs disparaît, au débit. Ce n'est pas une nouvelle charge."),
    operation('paiement-onss', SALAIRE, "Paiement de l'ONSS", "Virement à l'ONSS de la part personnelle et de la part patronale.", [['onss', 'D', personnel + patronal], ['banque', 'C', personnel + patronal]], `On paie les deux parts ensemble : ${arrondi(personnel)} + ${arrondi(patronal)} = ${arrondi(personnel + patronal)}.`),
    operation('paiement-precompte', SALAIRE, 'Paiement du précompte', "Virement à l'État du précompte retenu.", [['precompte', 'D', precompte], ['banque', 'C', precompte]], "L'entreprise verse ce qu'elle avait retenu : la dette disparaît, au débit."),
  ].slice(0, 2 + paiements);
}
const METHODE_SALAIRE = [
  "Débite 620 pour le brut entier. Les retenues ne diminuent pas la charge.",
  'Crédite une dette pour chacun : 453 pour le précompte, 454 pour l’ONSS, 455 pour le net.',
  "La part patronale est une deuxième charge (621), due elle aussi à l'ONSS.",
  'Au paiement, débite la dette et crédite la banque.',
];
const salaireJournal: Modele = {
  ...B1,
  id: 'salaire-journal',
  titre: 'Passer les salaires au journal',
  description: 'Enregistre les salaires, la cotisation patronale, puis les paiements.',
  categorie: 'cible',
  chapitreIds: ['personnel', 'livre-journal'],
  competences: [SALAIRE],
  difficultes: [1, 2, 3],
  generer: (alea, difficulte) => auJournal(alea, (e) => `Voici les opérations ${deEntreprise(e)} pour son personnel :`, dater(operationsSalaire(alea, difficulte), alea), { methode: METHODE_SALAIRE }),
};

/* ================= Fin d'exercice (B1 et B2) ================= */

interface Bien {
  id: string;
  texte: string;
  cle: ClePoste;
  amorti: ClePoste;
  ans: number[];
}
const BIENS: Bien[] = [
  { id: 'machine', texte: 'une machine', cle: 'machine', amorti: 'amortMachine', ans: [5, 10] },
  { id: 'mobilier', texte: 'du mobilier de bureau', cle: 'mobilier', amorti: 'amortMobilier', ans: [5, 10] },
  { id: 'vehicule', texte: 'une camionnette', cle: 'vehicule', amorti: 'amortVehicule', ans: [4, 5] },
];
/** Prix toujours divisible par la durée. */
function acquerir(alea: Alea) {
  const bien = alea.choisir(BIENS);
  const ans = alea.choisir(bien.ans);
  const prix = alea.montant(4000, 36_000, 200 * ans);
  return { bien, ans, prix, annuel: prix / ans };
}

const amortissementCalculer: Modele = {
  ...B1,
  id: 'amortissement-calculer',
  courts: true,
  titre: 'Calculer un amortissement linéaire',
  description: "Trouve l'amortissement de l'année, le total déjà amorti et la valeur comptable nette.",
  categorie: 'cible',
  chapitreIds: ['fin-exercice'],
  competences: ['amortissement-calculer'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const { bien, ans, prix, annuel } = acquerir(alea);
    const n = alea.entier(2, ans - 1);
    const mois = difficulte === 3 ? alea.choisir([3, 6, 9]) : 12;
    const premiere = (annuel * mois) / 12;
    const cumul = premiere + annuel * (n - 1);
    const competence = 'amortissement-calculer';
    const debut = { 12: '01/01', 9: '01/04', 6: '01/07', 3: '01/10' }[mois]!;
    return {
      enonce: [
        texte(`Le ${debut}/n, ${alea.choisir(ENTREPRISES).nom} achète et met en service ${bien.texte} : ${euros(prix)} hors TVA.`),
        texte(difficulte === 1 ? `Le bien est amorti en ${ans} ans, de façon linéaire.` : `Le bien est amorti au taux linéaire de ${taux(100 / ans)} par an.`),
        ...(mois < 12 ? [texte("La première année, l'amortissement se calcule seulement sur les mois d'utilisation.")] : []),
        texte(`Réponds pour la situation au 31/12, après ${n} exercices${mois < 12 ? ', le premier étant incomplet' : ''}.`),
      ],
      consigne: "La valeur comptable nette est ce qui reste du prix d'achat une fois les amortissements retirés.",
      methode: [
        "Amortissement d'une année complète = prix d'achat ÷ nombre d'années, ou prix d'achat × taux.",
        ...(mois < 12 ? ["Pour la première année, multiplie par le nombre de mois utilisés, puis divise par 12."] : []),
        'Additionne les amortissements de toutes les années passées.',
        "Valeur comptable nette = prix d'achat − total des amortissements.",
      ],
      duree: 6 + difficulte * 2,
      resolution: {
        ...VIDE,
        tolerance: 1,
        questions: [
          { id: 'annuel', intitule: "Amortissement d'une année complète", attendu: annuel, competence, explication: `${arrondi(prix)} ÷ ${ans} = ${euros(annuel)}.` },
          ...(mois < 12 ? [{ id: 'premiere', intitule: 'Amortissement de la première année', attendu: premiere, competence, explication: `${arrondi(annuel)} × ${mois} ÷ 12 = ${euros(premiere)}.` }] : []),
          { id: 'cumul', intitule: `Total des amortissements après ${n} exercices`, attendu: cumul, competence, explication: mois < 12 ? `${arrondi(premiere)} + ${n - 1} × ${arrondi(annuel)} = ${euros(cumul)}.` : `${n} × ${arrondi(annuel)} = ${euros(cumul)}.` },
          { id: 'nette', intitule: 'Valeur comptable nette', attendu: prix - cumul, competence, donnee: prix, formule: [{ question: 'cumul', signe: -1 }], explication: `${arrondi(prix)} − ${arrondi(cumul)} = ${euros(prix - cumul)}.` },
        ],
      },
    };
  },
};

const amortir = (competence: string): Fabrique => (alea) => {
  const { bien, ans, prix, annuel } = acquerir(alea);
  return operation('amortissement', competence, "Amortissement de l'année", `Amortissement de l'année : ${bien.texte}, prix d'achat ${euros(prix)}, amortissement linéaire en ${ans} ans, année complète.`, [['amortissements', 'D', annuel], [bien.amorti, 'C', annuel]], `${arrondi(prix)} ÷ ${ans} = ${arrondi(annuel)}. La perte de valeur est une charge, au débit. Au crédit, on utilise un compte qui se termine par 9 : le prix d'achat reste visible.`);
};
const STOCKS = [
  { id: 'marchandises', nom: 'marchandises', stock: 'stock', variation: 'variationMarchandises' },
  { id: 'matieres', nom: 'matières premières', stock: 'matieres', variation: 'variationMatieres' },
  { id: 'finis', nom: 'produits finis', stock: 'produitsFinis', variation: 'variationFinis' },
] as const;
const varierStock = (competence: string, rang: 0 | 1 | 2): Fabrique => (alea) => {
  const { id, nom, stock, variation } = STOCKS[rang];
  const [debut, fin] = [alea.montant(6000, 28_000, 50), alea.montant(6000, 28_000, 50)];
  const ecart = Math.abs(fin - debut);
  const hausse = fin > debut;
  return operation(`stock-${id}`, competence, `Variation du stock de ${nom}`, `Stock de ${nom} : ${euros(debut)} au 01/01 et ${euros(fin)} au 31/12, d'après l'inventaire.`, hausse ? [[stock, 'D', ecart], [variation, 'C', ecart]] : [[variation, 'D', ecart], [stock, 'C', ecart]], `Le stock ${hausse ? 'augmente' : 'diminue'} de ${arrondi(ecart)} : le compte de stock est ${hausse ? 'débité' : 'crédité'}. La variation s'inscrit de l'autre côté. On passe seulement la différence, pas le stock entier.`);
};
const finExerciceJournal: Modele = {
  ...B1,
  id: 'fin-exercice-journal',
  titre: "Passer les écritures de fin d'exercice",
  description: 'Amortis un bien et ajuste les stocks au 31 décembre.',
  categorie: 'cible',
  chapitreIds: ['fin-exercice'],
  competences: ['fin-amortissement', 'fin-stock'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const operations = [amortir('fin-amortissement')(alea, difficulte), varierStock('fin-stock', 0)(alea, difficulte), ...(difficulte > 1 ? [varierStock('fin-stock', 1)(alea, difficulte)] : []), ...(difficulte > 2 ? [varierStock('fin-stock', 2)(alea, difficulte)] : [])];
    return auJournal(alea, (e) => `L'exercice ${deEntreprise(e)} se termine le 31/12/n. Voici les données de l'inventaire :`, alea.melanger(operations), {
      methode: ["Amortissement : calcule la part de l'année, débite 630 et crédite le compte d'amortissements actés, qui se termine par 9.", 'Stock : compare le stock final au stock initial. Seule la différence est à inscrire.', 'Si le stock augmente, débite le stock. Sinon, crédite-le.'],
    });
  },
};

/* ================= B1 : mois complet avec TVA et salaires ================= */

const moisComplet: Modele = {
  ...B1,
  id: 'mois-tva-salaires',
  titre: 'Un mois avec TVA et salaires',
  description: 'Achats, ventes, salaires et paiements dans un même journal, puis le solde de TVA du mois.',
  categorie: 'combine',
  chapitreIds: ['tva', 'declaration-tva', 'personnel', 'livre-journal'],
  competences: [TVA, 'tva-solde', SALAIRE],
  difficultes: [3, 4],
  generer(alea, difficulte) {
    const base = OPERATIONS_TVA.slice(0, 5).map((o) => o.faire(alea, 3));
    const suite = difficulte === 4 ? OPERATIONS_TVA.slice(5).map((o) => o.faire(alea, 3)) : [];
    const operations = dater([...alea.melanger([...base, ...suite]), ...operationsSalaire(alea, difficulte - 2)], alea, '04').map((o, i) => ({ ...o, date: `${String(Math.min(30, 2 + i * 2)).padStart(2, '0')}/04` }));
    const somme = (cle: ClePoste) => operations.flatMap((o) => o.lignes).reduce((t, l) => (l.cle === cle ? t + l.montant : t), 0);
    const [due, deductible] = [somme('tvaPayer'), somme('tvaRecuperer')];
    if (due === deductible) throw new Error('Solde nul');
    return auJournal(alea, (e) => `Voici les opérations ${deEntreprise(e)} en avril :`, operations, { methode: [...METHODE_TVA, ...METHODE_SALAIRE, 'Pour le solde de TVA, compare le total de 451 au total de 411.'], questions: questionsSoldeTva(due, deductible, false) });
  },
};

/* ================= B2 ================= */

const stocksB2: Modele = {
  ...B2,
  id: 'b2-variation-stocks',
  titre: 'Enregistrer la variation des stocks',
  description: 'Ajuste les stocks de marchandises, de matières premières et de produits finis après l’inventaire.',
  categorie: 'cible',
  chapitreIds: ['b2-stocks'],
  competences: ['kp-stocks'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const rangs = difficulte === 1 ? ([0] as const) : difficulte === 2 ? ([0, 1] as const) : ([0, 1, 2] as const);
    const competence = 'kp-stocks';
    const operations = rangs.map((r) => varierStock(competence, r)(alea, difficulte));
    const questions = operations.flatMap((o, i): Question[] => {
      const hausse = STOCKS.some((s) => s.stock === o.lignes[0]!.cle);
      return [
        { id: `montant-${o.id}`, intitule: `${maj(STOCKS[rangs[i]!].nom)} : montant de la variation`, attendu: o.lignes[0]!.montant, competence, explication: o.explication },
        { id: `sens-${o.id}`, intitule: `${maj(STOCKS[rangs[i]!].nom)} : sens de la variation`, choix: ['Hausse du stock', 'Baisse du stock'], attendu: [hausse ? 'Hausse du stock' : 'Baisse du stock'], competence, explication: o.explication },
      ];
    });
    return auJournal(alea, (e) => `Voici les stocks ${deEntreprise(e)}, avant et après l'inventaire :`, operations, { questions, methode: ['Variation = stock final − stock initial.', 'Les marchandises et les matières premières corrigent les achats : groupe 609.', 'Les produits finis corrigent la production : groupe 71.'] });
  },
};

const cession: Modele = {
  ...B2,
  id: 'b2-cession',
  titre: 'Vendre un bien : plus-value ou moins-value',
  description: 'Calcule la valeur comptable nette, puis le gain ou la perte, et passe l’écriture de sortie.',
  categorie: 'cible',
  chapitreIds: ['b2-plus-values', 'b2-amortissements'],
  competences: ['kp-cession-calculer', 'kp-cession-ecriture', 'kp-amortir'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const { bien, ans, prix, annuel } = acquerir(alea);
    const n = alea.entier(1, ans - 1);
    const cumul = annuel * n;
    const nette = prix - cumul;
    const gain = alea.choisir([true, false]);
    const ecart = Math.round((nette * alea.entier(8, 35)) / 100 / 5000) * 5000;
    const vente = gain ? nette + ecart : nette - ecart;
    // Un bien d'occasion ne se revend pas plus cher que son prix d'achat.
    if (ecart === 0 || vente >= prix) throw new Error('Vente peu réaliste');
    const calcul = 'kp-cession-calculer';
    // Au dernier niveau, l'amortissement de l'année de vente reste à passer.
    const sens = ['Plus-value', 'Moins-value'];
    const dotation = operation('dotation', 'kp-amortir', "Amortissement de l'année de vente", `Amortissement de l'année pour ce bien. L'entreprise compte l'année de vente en entier.`, [['amortissements', 'D', annuel], [bien.amorti, 'C', annuel]], `${arrondi(prix)} ÷ ${ans} = ${arrondi(annuel)}. Il faut amortir jusqu'à la vente avant de sortir le bien.`);
    const sortie = operation('sortie', 'kp-cession-ecriture', 'Vente du bien', `Vente de ce bien pour ${euros(vente)}, payée tout de suite par virement.`, [['banque', 'D', vente], [bien.amorti, 'D', cumul], ...(gain ? [] : ([['moinsValue', 'D', ecart]] as Lignes)), [bien.cle, 'C', prix], ...(gain ? ([['plusValue', 'C', ecart]] as Lignes) : [])], `Le bien sort pour son prix d'achat, au crédit, et ses amortissements sortent au débit. La banque reçoit ${arrondi(vente)}. La différence de ${arrondi(ecart)} est une ${gain ? 'plus-value, au crédit' : 'moins-value, au débit'}.`);
    const questions: Question[] = [
      { id: 'cumul', intitule: 'Total des amortissements à la date de vente', attendu: cumul, competence: calcul, explication: `${n} × ${arrondi(annuel)} = ${euros(cumul)}.` },
      { id: 'nette', intitule: 'Valeur comptable nette', attendu: nette, competence: calcul, donnee: prix, formule: [{ question: 'cumul', signe: -1 }], explication: `${arrondi(prix)} − ${arrondi(cumul)} = ${euros(nette)}.` },
      { id: 'ecart', intitule: 'Montant de la plus-value ou de la moins-value', attendu: ecart, competence: calcul, donnee: gain ? vente : -vente, formule: [{ question: 'nette', signe: gain ? -1 : 1 }], explication: `On compare le prix de vente (${arrondi(vente)}) à la valeur comptable nette (${arrondi(nette)}) : ${euros(ecart)}.` },
      { id: 'sens', intitule: "S'agit-il d'une plus-value ou d'une moins-value ?", choix: sens, attendu: [sens[gain ? 0 : 1]!], competence: calcul, explication: `Le prix de vente est ${gain ? 'plus grand' : 'plus petit'} que la valeur comptable nette.` },
    ];
    return auJournal(
      alea,
      (e) => `${maj(e)} a acheté ${bien.texte} pour ${euros(prix)}, à amortir en ${ans} ans de façon linéaire. ${difficulte === 3 ? `Au 01/01/n, ${n === 1 ? "aucun amortissement n'a encore été passé" : `${n - 1} ${n === 2 ? 'année complète est déjà amortie' : 'années complètes sont déjà amorties'}`}.` : `À la date de vente, ${n === 1 ? 'une année complète est amortie' : `${n} années complètes sont amorties`}.`}`,
      difficulte === 3 ? [dotation, sortie] : [sortie],
      { questions, notes: ['On ne tient pas compte de la TVA.'], methode: ['Calcule tout ce qui a été amorti jusqu’à la vente.', "Valeur comptable nette = prix d'achat − amortissements.", 'Compare le prix de vente à cette valeur : plus haut, c’est une plus-value ; plus bas, une moins-value.', "Dans l'écriture, fais sortir le prix d'achat et les amortissements."] },
    );
  },
};

const CREANCE = 'kp-creances';
const creerCreance = (alea: Alea) => {
  const base = alea.montant(1000, 9000, 100);
  return { base, ttc: base + pour(base, 21) };
};
const creances: Modele = {
  ...B2,
  id: 'b2-creances-douteuses',
  titre: 'Traiter des créances douteuses',
  description: 'Transfère la créance, enregistre la perte probable hors TVA, puis la perte certaine ou la reprise.',
  categorie: 'cible',
  chapitreIds: ['b2-creances'],
  competences: [CREANCE],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const a = creerCreance(alea);
    const part = alea.choisir([20, 30, 40, 50, 60]);
    const perte = pour(a.base, part);
    const operations = [
      operation('transfert', CREANCE, 'Transfert en créances douteuses', `Le client Adam a de graves difficultés de paiement. Il doit ${euros(a.ttc)}, TVA de 21 % comprise. Transfère sa créance.`, [['douteux', 'D', a.ttc], ['clients', 'C', a.ttc]], 'La créance existe toujours, TVA comprise : elle change seulement de compte.'),
      operation('reduction', CREANCE, 'Réduction de valeur', `Au 31/12, l'entreprise pense perdre ${part} % de la créance du client Adam.`, [['dotationCreances', 'D', perte], ['rvCreances', 'C', perte]], `La réduction se calcule hors TVA : ${arrondi(a.ttc)} ÷ 1,21 = ${arrondi(a.base)}, puis × ${part} % = ${arrondi(perte)}. La TVA pourra être récupérée si la perte devient certaine.`),
    ];
    if (difficulte > 1) {
      const b = creerCreance(alea);
      operations.push(operation('perte', CREANCE, 'Perte certaine', `La faillite du client Bodart est terminée. Il devait ${euros(b.ttc)}, TVA de 21 % comprise, déjà en créances douteuses. Rien ne sera payé. Aucune réduction de valeur n'avait été passée, et la TVA est récupérable.`, [['perteCreance', 'D', b.base], ['tvaRegularisee', 'D', b.ttc - b.base], ['douteux', 'C', b.ttc]], `La créance disparaît en entier, au crédit. La perte de l'entreprise est le montant hors TVA (${arrondi(b.base)}) ; la TVA (${arrondi(b.ttc - b.base)}) redevient une créance sur l'État.`));
    }
    if (difficulte > 2) {
      const m = alea.montant(300, 2400, 50);
      operations.push(operation('reprise', CREANCE, 'Reprise de réduction de valeur', `Le client Claes a finalement tout payé, et son paiement est déjà enregistré. Une réduction de valeur de ${euros(m)} avait été passée l'année précédente. Elle n'a plus de raison d'être.`, [['rvCreances', 'D', m], ['dotationCreances', 'C', m]], "La perte probable n'a pas eu lieu : on annule la réduction. Le compte 409 est débité et la charge est reprise, au crédit (6341)."));
    }
    const calcul: Question[] = [
      { id: 'hors-tva', intitule: 'Client Adam : créance hors TVA', attendu: a.base, competence: CREANCE, explication: `${arrondi(a.ttc)} ÷ 1,21 = ${euros(a.base)}.` },
      { id: 'reduction', intitule: 'Client Adam : réduction de valeur', attendu: perte, competence: CREANCE, explication: `${arrondi(a.base)} × ${part} % = ${euros(perte)}.` },
    ];
    return auJournal(alea, (e) => `Voici la situation de clients ${deEntreprise(e)} au 31/12/n :`, operations, { questions: calcul, methode: ['Transfère la créance entière, TVA comprise, de 400 vers 407.', 'Calcule la perte probable sur le montant hors TVA.', 'Perte probable : 634 au débit, 409 au crédit. Perte certaine : 642 au débit, et la créance disparaît.'] });
  },
};

const PROVISION = 'kp-provisions';
const doterLitige: Fabrique = (alea) => {
  const m = alea.montant(2000, 15_000, 250);
  return operation('litige', PROVISION, 'Provision pour litige', `Un client mécontent a saisi le tribunal en novembre. L'avocat pense que l'entreprise devra payer environ ${euros(m)} l'an prochain.`, [['dotationLitige', 'D', m], ['provisionLitige', 'C', m]], "Le risque est né cette année et la perte est probable : on crée une provision. La charge s'inscrit maintenant, au débit, même si rien n'est encore payé.");
};
const provisions: Modele = {
  ...B2,
  id: 'b2-provisions-risques',
  titre: 'Créer et reprendre des provisions',
  description: "Enregistre un risque probable, puis utilise ou annule une provision devenue inutile.",
  categorie: 'cible',
  chapitreIds: ['b2-provisions'],
  competences: [PROVISION],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const cout = alea.montant(8000, 30_000, 500);
    const facture = alea.montant(6000, 28_000, 100);
    const annees = alea.choisir([4, 5]);
    const entretien = operation('entretien', PROVISION, 'Provision pour gros entretien', `La toiture devra être refaite dans ${annees} ans. Coût prévu : ${euros(cout * annees)}. L'entreprise répartit ce coût en parts égales, à partir de cette année.`, [['dotationEntretien', 'D', cout], ['provisionEntretien', 'C', cout]], `${arrondi(cout * annees)} ÷ ${annees} = ${arrondi(cout)}. Chaque année supporte une part de la dépense future.`);
    const reprise = operation('utilisation', PROVISION, 'Utilisation de la provision', `Les travaux de façade sont terminés et leur facture est déjà enregistrée. La provision de ${euros(facture)} créée pour ces travaux n'est plus nécessaire.`, [['provisionEntretien', 'D', facture], ['dotationEntretien', 'C', facture]], "La provision a rempli son rôle : elle disparaît, au débit. La reprise au crédit (6361) compense la charge réelle de la facture.");
    const operations = difficulte === 1 ? [doterLitige(alea, 1)] : difficulte === 2 ? [doterLitige(alea, 2), entretien] : [doterLitige(alea, 3), entretien, reprise];
    return auJournal(alea, (e) => `Voici des informations ${deEntreprise(e)} au 31/12/n :`, difficulte === 1 ? [operations[0]!, reprise] : operations, { methode: ["Demande-toi si le risque est né cette année et s'il est probable.", 'Pour créer une provision : une dotation au débit (groupe 63), la provision au crédit (groupe 16).', 'Pour utiliser ou annuler une provision : les mêmes comptes, dans l’autre sens.'] });
  },
};

const RECLASSER = 'kp-reclassement';
const reclasser = (id: string, cas: 0 | 1): Fabrique => (alea) => {
  const annuel = alea.montant(4000, 18_000, 500);
  const ans = alea.entier(3, 8);
  const bien = ['le bâtiment', 'les machines'][cas]!;
  return operation(id, RECLASSER, `Reclassement de l'emprunt pour ${bien}`, `Emprunt bancaire pour ${bien} : ${euros(annuel * ans)} encore dus, à rembourser en ${ans} tranches annuelles égales. La prochaine tranche est à payer le 30/06/n+1.`, [['emprunt', 'D', annuel], ['detteEchue', 'C', annuel]], `${arrondi(annuel * ans)} ÷ ${ans} = ${arrondi(annuel)}. Seule la tranche à payer dans les douze mois quitte le compte 17 pour le compte 42. La banque ne bouge pas : rien n'est encore payé.`);
};
const reclassement: Modele = {
  ...B2,
  id: 'b2-reclasser-dettes',
  titre: "Reclasser une dette à plus d'un an",
  description: "Repère la part d'un emprunt à payer dans l'année et change-la de compte.",
  categorie: 'cible',
  chapitreIds: ['b2-reclassement'],
  competences: [RECLASSER],
  difficultes: [1, 2],
  generer(alea, difficulte) {
    const operations = [reclasser('emprunt-batiment', 0)(alea, difficulte), ...(difficulte > 1 ? [reclasser('emprunt-machines', 1)(alea, difficulte)] : [])];
    const questions = operations.flatMap((o, i): Question[] => {
      const annuel = o.lignes[0]!.montant;
      return [{ id: `part-${i}`, intitule: `Emprunt ${i + 1} : part à payer dans l'année`, attendu: annuel, competence: RECLASSER, explication: o.explication }];
    });
    return auJournal(alea, (e) => `Voici les emprunts ${deEntreprise(e)} au 31/12/n :`, operations, { questions, methode: ["Cherche la part de l'emprunt à rembourser dans les douze prochains mois.", "Fais sortir cette part de 17, au débit, et inscris-la en 42, au crédit.", 'Le reste de la dette ne change pas.'] });
  },
};

const REGUL = ['490 Charges à reporter', '491 Produits acquis', '492 Charges à imputer', '493 Produits à reporter'] as const;
const CHOISIR = 'kp-regularisation-choisir';
const REGULARISER = 'kp-regularisation-ecriture';
/** Quatre situations types ; `mois` est la part qui concerne l'autre exercice ou celui-ci, selon le cas. */
const regulariser = (cas: 0 | 1 | 2 | 3, alea: Alea) => {
  const mensuel = alea.montant(60, 900, 10);
  const mois = alea.entier(2, 10);
  const annuel = mensuel * 12;
  const part = mensuel * mois;
  // Le premier jour du mois qui laisse exactement `mois` mois de l'autre côté du 31 décembre.
  const premier = String(mois + 1).padStart(2, '0');
  const [prochain, fin] = [String(13 - mois).padStart(2, '0'), String(12 - mois).padStart(2, '0')];
  const JOURS: Record<string, string> = { '02': '28', '04': '30', '06': '30', '09': '30', '11': '30' };
  const echeance = `${JOURS[fin] ?? '31'}/${fin}/n+1`;
  const calcul = `${arrondi(annuel)} × ${mois} ÷ 12 = ${arrondi(part)}.`;
  const donnees = [
    { id: 'assurance', libelle: "Assurance payée d'avance", enonce: `Prime d'assurance de ${euros(annuel)} payée et enregistrée le 01/${premier}/n, pour douze mois.`, lignes: [['chargesReporter', 'D', part], ['services', 'C', part]] as Lignes, explication: `${mois} mois concernent n+1 : ${calcul} Cette part n'est pas une charge de cette année : on la retire de la charge, au crédit, et on la garde en 490.` },
    { id: 'interets-placement', libelle: 'Intérêts gagnés, pas encore reçus', enonce: `Un placement fait le 01/${prochain}/n rapportera ${euros(annuel)} d'intérêts pour douze mois, versés le ${echeance}.`, lignes: [['produitsAcquis', 'D', part], ['interetsRecus', 'C', part]] as Lignes, explication: `${mois} mois sont déjà gagnés au 31/12 : ${calcul} Le produit appartient à cette année, même s'il n'est pas encore reçu.` },
    { id: 'interets-emprunt', libelle: 'Intérêts dus, pas encore payés', enonce: `Un emprunt reçu le 01/${prochain}/n coûte ${euros(annuel)} d'intérêts pour douze mois, à payer le ${echeance}.`, lignes: [['interets', 'D', part], ['chargesImputer', 'C', part]] as Lignes, explication: `${mois} mois sont déjà courus au 31/12 : ${calcul} La charge appartient à cette année, même si elle n'est pas encore payée.` },
    { id: 'loyer-recu', libelle: "Loyer reçu d'avance", enonce: `Loyer de ${euros(annuel)} reçu et enregistré le 01/${premier}/n, pour douze mois de location d'un entrepôt.`, lignes: [['loyersRecus', 'D', part], ['produitsReporter', 'C', part]] as Lignes, explication: `${mois} mois concernent n+1 : ${calcul} Cette part n'est pas un produit de cette année : on la retire du produit, au débit, et on la garde en 493.` },
  ] as const;
  return { cas, part, ...donnees[cas] };
};
const TOUS_CAS = [0, 1, 2, 3] as const;
const METHODE_REGUL = [
  "Demande-toi d'abord s'il s'agit d'une charge ou d'un produit.",
  "Regarde ensuite si c'est déjà payé ou reçu, et compte les mois qui concernent l'autre année.",
  'Déjà payé ou reçu, mais pour l’année suivante : à reporter (490 ou 493). Pas encore payé ou reçu, mais pour cette année : à imputer (492) ou acquis (491).',
];
const regulChoisir: Modele = {
  ...B2,
  id: 'b2-regularisation-choisir',
  courts: true,
  titre: 'Choisir le compte de régularisation',
  description: "Trouve le bon compte et le montant qui concerne l'autre exercice.",
  categorie: 'cible',
  chapitreIds: ['b2-regularisation'],
  competences: [CHOISIR],
  difficultes: [1, 2],
  generer(alea, difficulte) {
    const cas = alea.melanger(TOUS_CAS).slice(0, difficulte * 2).map((c) => regulariser(c, alea));
    return {
      enonce: [texte("L'exercice se termine le 31/12/n. Pour chaque situation, trouve le compte de régularisation et le montant à y inscrire."), liste(cas.map((c) => c.enonce), true)],
      consigne: "Pour chaque situation, donne deux réponses : le compte de régularisation, et la part calculée au mois près.",
      methode: METHODE_REGUL,
      duree: 4 + cas.length * 4,
      resolution: {
        ...VIDE,
        questions: cas.flatMap((c, i): Question[] => [
          { id: `compte-${c.id}`, intitule: `Situation ${i + 1} : compte`, choix: [...REGUL], attendu: [REGUL[c.cas]], competence: CHOISIR, explication: c.explication },
          { id: `montant-${c.id}`, intitule: `Situation ${i + 1} : montant`, attendu: c.part, competence: CHOISIR, explication: c.explication },
        ]),
      },
    };
  },
};
const ecrireRegul = (cas: 0 | 1 | 2 | 3): Fabrique => (alea) => {
  const c = regulariser(cas, alea);
  return operation(c.id, REGULARISER, c.libelle, c.enonce, c.lignes, c.explication);
};
const regulJournal: Modele = {
  ...B2,
  id: 'b2-regularisation-journal',
  titre: 'Passer les écritures de régularisation',
  description: "Rattache chaque charge et chaque produit à la bonne année.",
  categorie: 'cible',
  chapitreIds: ['b2-regularisation'],
  competences: [REGULARISER],
  difficultes: [1, 2, 3],
  generer: (alea, difficulte) =>
    auJournal(alea, (e) => `L'exercice ${deEntreprise(e)} se termine le 31/12/n. Régularise ces situations :`, alea.melanger(TOUS_CAS).slice(0, 1 + difficulte).map((c) => ecrireRegul(c)(alea, difficulte)), { methode: [...METHODE_REGUL, "L'autre compte de l'écriture est la charge ou le produit concerné."] }),
};

const affectation: Modele = {
  ...B2,
  id: 'b2-affecter-resultat',
  titre: "Affecter le bénéfice de l'exercice",
  description: 'Calcule la réserve légale, les dividendes et le bénéfice à reporter, puis passe les écritures.',
  categorie: 'cible',
  chapitreIds: ['b2-affectation'],
  competences: ['kp-affectation-calculer', 'kp-affectation-ecriture'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const capital = alea.montant(62_000, 200_000, 2000);
    const perte = difficulte > 1 ? alea.montant(2000, 9000, 1000) : 0;
    const aAffecter = alea.montant(30_000, 90_000, 1000);
    const benefice = aAffecter + perte;
    const plafond = capital / 10;
    const calculee = pour(aAffecter, 5);
    // Au dernier niveau, il manque moins de 5 % pour atteindre le plafond.
    const manque = difficulte === 3 ? Math.round(calculee / 2 / 10_000) * 10_000 : calculee + alea.montant(1000, 2000, 100);
    const reserve = plafond - manque;
    if (reserve <= 0 || manque <= 0) throw new Error('Réserve impossible');
    const dotation = Math.min(calculee, manque);
    const actions = alea.choisir([500, 1000]);
    const unitaire = alea.entier(8, 24) * 100;
    const dividende = actions * unitaire;
    const report = aAffecter - dotation - dividende;
    if (report <= 0) throw new Error('Report impossible');
    const [calcul, ecriture] = ['kp-affectation-calculer', 'kp-affectation-ecriture'];
    const operations = [
      ...(perte ? [operation('perte', ecriture, 'Perte ancienne', "Couverture de la perte reportée de l'exercice précédent.", [['perteAnterieure', 'D', perte], ['perteReportee', 'C', perte]], "Le bénéfice couvre d'abord la perte ancienne : elle disparaît du bilan, au crédit.")] : []),
      operation('reserve', ecriture, 'Réserve légale', 'Dotation à la réserve légale.', [['dotationReserve', 'D', dotation], ['reserveLegale', 'C', dotation]], `${calculee > manque ? `5 % donneraient ${arrondi(calculee)}, mais il ne manque que ${arrondi(manque)} pour atteindre 10 % du capital.` : `${arrondi(aAffecter)} × 5 % = ${arrondi(dotation)}.`} La réserve augmente au crédit.`),
      operation('dividendes', ecriture, 'Dividendes', "Attribution d'un dividende aux actionnaires.", [['remunerationCapital', 'D', dividende], ['dividendes', 'C', dividende]], `${actions} actions × ${arrondi(unitaire)} = ${arrondi(dividende)}. Ce n'est pas encore payé : c'est une dette, au crédit de 471.`),
      operation('report', ecriture, 'Bénéfice à reporter', 'Report du solde à l’exercice suivant.', [['beneficeAReporter', 'D', report], ['beneficeReporte', 'C', report]], `Ce qui reste : ${arrondi(aAffecter)} − ${arrondi(dotation)} − ${arrondi(dividende)} = ${arrondi(report)}. Il reste dans les capitaux propres.`),
    ];
    const questions: Question[] = [
      ...(perte ? [{ id: 'a-affecter', intitule: 'Bénéfice à affecter, après la perte ancienne', attendu: aAffecter, competence: calcul, explication: `${arrondi(benefice)} − ${arrondi(perte)} = ${euros(aAffecter)}.` }] : []),
      { id: 'dotation', intitule: 'Dotation à la réserve légale', attendu: dotation, competence: calcul, explication: operations.find((o) => o.id === 'reserve')!.explication },
      { id: 'dividende', intitule: 'Total des dividendes', attendu: dividende, competence: calcul, explication: `${actions} × ${arrondi(unitaire)} = ${euros(dividende)}.` },
      { id: 'report', intitule: 'Bénéfice à reporter', attendu: report, competence: calcul, ...(perte ? {} : { donnee: aAffecter }), formule: [...(perte ? [{ question: 'a-affecter', signe: 1 as const }] : []), { question: 'dotation', signe: -1 }, { question: 'dividende', signe: -1 }], explication: `${arrondi(aAffecter)} − ${arrondi(dotation)} − ${arrondi(dividende)} = ${euros(report)}.` },
    ];
    return auJournal(
      alea,
      () => `Une société anonyme a réalisé un bénéfice de ${euros(benefice)}, après impôts.${perte ? ` Elle a encore une perte reportée de ${euros(perte)}.` : ''} Son capital est de ${euros(capital)} et sa réserve légale de ${euros(reserve)}. Elle attribue un dividende brut de ${euros(unitaire)} à chacune de ses ${actions} actions et reporte le reste.`,
      operations,
      { questions, notes: [`La réserve légale reçoit 5 % du bénéfice${perte ? ', après avoir retiré la perte reportée' : ''}, jusqu'à ce qu'elle atteigne 10 % du capital. On ne tient pas compte du précompte mobilier.`], methode: [...(perte ? ["Retire d'abord la perte reportée du bénéfice."] : []), 'Calcule 5 % pour la réserve légale, puis vérifie que la réserve ne dépasse pas 10 % du capital.', 'Dividendes = nombre d’actions × dividende par action.', 'Le reste est à reporter.', 'Les comptes du groupe 69 vont au débit ; la réserve, la dette et le report vont au crédit.'] },
    );
  },
};

const inventaire: Modele = {
  ...B2,
  id: 'b2-inventaire',
  titre: "Toutes les écritures d'inventaire",
  description: 'Amortissement, stocks, provision, dette à reclasser et régularisations dans un même dossier.',
  categorie: 'synthese',
  chapitreIds: ['b2-stocks', 'b2-amortissements', 'b2-provisions', 'b2-reclassement', 'b2-regularisation'],
  competences: ['kp-amortir', 'kp-stocks', PROVISION, RECLASSER, REGULARISER],
  difficultes: [4, 5],
  generer(alea, difficulte) {
    const fabriques = [amortir('kp-amortir'), varierStock('kp-stocks', 0), doterLitige, reclasser('emprunt-batiment', 0), ecrireRegul(0), ecrireRegul(2), ...(difficulte === 5 ? [varierStock('kp-stocks', 2), ecrireRegul(1), ecrireRegul(3)] : [])];
    return auJournal(alea, (e) => `L'exercice ${deEntreprise(e)} se termine le 31/12/n. Voici le dossier d'inventaire :`, alea.melanger(fabriques).map((f) => f(alea, difficulte)), {
      methode: ["Reconnais d'abord le type de chaque situation : amortissement, stock, provision, dette ou régularisation.", "Calcule le montant qui concerne l'année n.", "Choisis les deux comptes, puis leur côté. Aucune de ces écritures ne touche la banque."],
      duree: difficulte === 4 ? 40 : 60,
    });
  },
};

export const MODELES_SUITE: readonly Modele[] = [tvaCalculer, tvaJournal, tvaPeriode, salaireCalculer, salaireJournal, amortissementCalculer, finExerciceJournal, moisComplet, stocksB2, cession, creances, provisions, reclassement, regulChoisir, regulJournal, affectation, inventaire];
