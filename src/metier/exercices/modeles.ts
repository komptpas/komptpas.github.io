/**
 * Modèles d'exercices rédigés et vérifiés pour KOMPT'PAS. Chaque modèle tire des données nouvelles, puis
 * `generation.ts` contrôle le résultat avant de le proposer. Ajouter un modèle ici suffit pour qu'il apparaisse.
 */
import type { Annexe, Bloc } from '../../contenu/types';
import { ecrireMontant, euros } from '../montants';
import { RUBRIQUES, sensNormal, solde, soldes } from './comptabilite';
import { POSTES, postes, type ClePoste } from './postes';
import type { Alea, CleRubrique, CompteUtilise, ContenuGenere, Difficulte, Intrus, LigneEcriture, Modele, OperationComptable, Question, Resolution, Sens } from './types';

const MATIERE = 'comptabilite-generale-b1';
const commun = { version: 1, niveau: 'B1', matiereId: MATIERE } as const;
const texte = (t: string): Bloc => ({ type: 'texte', texte: t });
const liste = (elements: string[], ordonnee = false): Bloc => ({ type: 'liste', elements, ordonnee });

const VIDE: Resolution = { comptes: [], ouverture: [], operations: [], intrus: [], questions: [], travaux: [], numerosExiges: false };

export const COMPETENCES_BILAN: NonNullable<Resolution['competencesBilan']> = {
  classer: {
    immobilises: 'bilan-classer-actif',
    circulants: 'bilan-classer-actif',
    propres: 'bilan-classer-passif',
    long: 'bilan-classer-passif',
    court: 'bilan-classer-passif',
  },
  calculer: 'bilan-calculer-capital',
  construire: 'bilan-construire-complet',
};

const ENTREPRISES = [
  { nom: "l'imprimerie Delvaux" },
  { nom: 'la menuiserie Renard' },
  { nom: 'le garage Mertens' },
  { nom: "l'agence Horizon" },
  { nom: 'la boulangerie Simon' },
  { nom: "l'entreprise de jardinage Vertigo" },
  { nom: 'le studio photo Claes' },
  { nom: 'la société de nettoyage Brillant' },
] as const;
const maj = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const deEntreprise = (nom: string) => (nom.startsWith('le ') ? `du ${nom.slice(3)}` : `de ${nom}`);

/* ---------- Classer les éléments ---------- */

const HORS_BILAN = "Hors du bilan de l'entreprise";
interface Element {
  id: string;
  texte: string;
  rubrique: CleRubrique | 'hors';
  explication: string;
  min: Difficulte;
}
const immo = (id: string, t: string, min: Difficulte = 1): Element => ({
  id,
  texte: t,
  rubrique: 'immobilises',
  explication: "L'entreprise le garde plusieurs années pour travailler.",
  min,
});
const ELEMENTS: Element[] = [
  immo('batiment', 'Le bâtiment où se trouve l’atelier'),
  immo('machine', 'Une machine de production'),
  immo('bureaux', 'Les bureaux et les armoires du secrétariat'),
  immo('licence', 'Une licence de logiciel utilisée pendant cinq ans', 2),
  immo('camion', 'La camionnette de livraison'),
  { id: 'stock', texte: 'Les marchandises en magasin', rubrique: 'circulants', explication: 'Elles sont achetées pour être revendues.', min: 1 },
  { id: 'client', texte: 'Une facture que le client Lambert doit encore payer', rubrique: 'circulants', explication: "Le client doit de l'argent à l'entreprise : c'est une créance.", min: 1 },
  { id: 'banque', texte: "L'argent sur le compte à vue", rubrique: 'circulants', explication: "Cet argent est disponible tout de suite.", min: 1 },
  { id: 'caisse', texte: 'Les billets et les pièces en caisse', rubrique: 'circulants', explication: "Cet argent est disponible tout de suite.", min: 1 },
  { id: 'terme', texte: 'Une somme placée sur un compte à terme pour six mois', rubrique: 'circulants', explication: "C'est un placement de trésorerie, récupéré dans l'année.", min: 2 },
  { id: 'capital', texte: "L'argent apporté par les propriétaires", rubrique: 'propres', explication: "Il appartient aux propriétaires et n'a pas de date de remboursement.", min: 1 },
  { id: 'emprunt', texte: 'Un emprunt bancaire à rembourser en une fois dans huit ans', rubrique: 'long', explication: "Il sera remboursé dans plus d'un an.", min: 1 },
  { id: 'fournisseur', texte: "Une facture d'achat à payer dans 30 jours", rubrique: 'court', explication: "L'entreprise doit payer cette somme dans l'année.", min: 1 },
  { id: 'tva', texte: 'La TVA à payer le mois prochain', rubrique: 'court', explication: "L'entreprise doit payer cette somme dans l'année.", min: 2 },
  { id: 'salaires', texte: 'Les salaires du mois, pas encore versés', rubrique: 'court', explication: "L'entreprise doit payer cette somme dans l'année.", min: 2 },
  { id: 'credit-court', texte: 'Un crédit bancaire à rembourser dans dix mois', rubrique: 'court', explication: "C'est la date de remboursement qui compte : moins d'un an.", min: 3 },
  { id: 'voitures-vente', texte: 'Les voitures exposées par un concessionnaire', rubrique: 'circulants', explication: "Le concessionnaire les a achetées pour les revendre : l'usage décide, pas la nature du bien.", min: 3 },
  { id: 'maison', texte: 'La maison privée du propriétaire', rubrique: 'hors', explication: "Elle fait partie de son patrimoine privé, pas de celui de l'entreprise.", min: 3 },
  { id: 'pret', texte: "Un prêt accordé à un voisin, qu'il rembourse dans quatre mois", rubrique: 'circulants', explication: "Le voisin doit de l'argent à l'entreprise : c'est une créance à un an au plus.", min: 3 },
  { id: 'participation', texte: "Des actions d'une filiale que l'entreprise veut garder", rubrique: 'immobilises', explication: "Elle veut les conserver durablement : c'est une immobilisation financière.", min: 4 },
  { id: 'reserve', texte: "Les bénéfices des années précédentes laissés dans l'entreprise", rubrique: 'propres', explication: "Ils appartiennent aux propriétaires : ce sont des réserves.", min: 4 },
];

const classer: Modele = {
  ...commun,
  id: 'bilan-classer',
  titre: 'Classer les éléments du bilan',
  description: 'Choisis la bonne rubrique pour chaque élément du patrimoine.',
  categorie: 'cible',
  chapitreIds: ['bilan'],
  competences: ['bilan-classer-actif', 'bilan-classer-passif', 'bilan-distinguer-emplois-ressources'],
  difficultes: [1, 2, 3, 4],
  generer(alea, difficulte) {
    const possibles = ELEMENTS.filter((e) => e.min <= difficulte);
    const nombre = 4 + difficulte * 2;
    // Les éléments propres au niveau choisi sont toujours présents, avec au moins un poste de passif.
    const propres = alea.melanger(possibles.filter((e) => e.min === difficulte && difficulte > 1)).slice(0, 4);
    const obligatoires = ['actif', 'passif'].flatMap((cote) =>
      alea.melanger(possibles.filter((e) => e.rubrique !== 'hors' && RUBRIQUES[e.rubrique].cote === cote && !propres.includes(e))).slice(0, 2),
    );
    const autres = alea.melanger(possibles.filter((e) => !propres.includes(e) && !obligatoires.includes(e)));
    const elements = alea.melanger([...propres, ...obligatoires, ...autres].slice(0, nombre));
    const choix = [...Object.values(RUBRIQUES).map((r) => r.intitule), ...(difficulte >= 3 ? [HORS_BILAN] : [])];
    return {
      enonce: [
        texte('Voici des éléments relevés dans plusieurs entreprises. Dans le tableau de réponses, choisis pour chacun la rubrique du bilan où il se place.'),
      ],
      consigne: "Pour chaque ligne, tu dois dire où l'élément se range dans un bilan. Il n'y a rien à calculer.",
      methode: [
        "Demande-toi d'abord si l'entreprise possède l'élément (actif) ou si elle doit cet argent à quelqu'un (passif).",
        "Pour l'actif : l'entreprise le garde-t-elle durablement pour travailler, ou va-t-il se transformer en argent dans l'année ?",
        "Pour le passif : l'argent vient-il des propriétaires ou d'un tiers ? Et si c'est un tiers, faut-il le rembourser dans l'année ou plus tard ?",
      ],
      duree: 5 + nombre,
      resolution: {
        ...VIDE,
        questions: elements.map((e) => ({
          id: `classer-${e.id}`,
          intitule: e.texte,
          choix,
          attendu: [e.rubrique === 'hors' ? HORS_BILAN : RUBRIQUES[e.rubrique].intitule],
          explication: e.explication,
          competence:
            e.rubrique === 'hors' ? 'bilan-distinguer-emplois-ressources' : COMPETENCES_BILAN.classer[e.rubrique],
        })),
      },
    };
  },
};

/* ---------- Situations de départ ---------- */

const FOURCHETTES: Record<string, [number, number, number]> = {
  terrain: [30_000, 90_000, 1000],
  immeuble: [120_000, 280_000, 5000],
  machine: [12_000, 48_000, 500],
  mobilier: [4000, 26_000, 250],
  vehicule: [14_000, 32_000, 500],
  licence: [1200, 4800, 100],
  stock: [6000, 28_000, 250],
  clients: [5000, 16_000, 100],
  pret: [800, 3500, 100],
  terme: [5000, 25_000, 1000],
  banque: [22_000, 48_000, 100],
  caisse: [1200, 3900, 50],
  emprunt: [40_000, 90_000, 1000],
  creditCourt: [3000, 9500, 250],
  fournisseurs: [4000, 14_000, 50],
  impots: [900, 4500, 50],
  onss: [700, 3200, 50],
  salaires: [1800, 6400, 100],
};
const PHRASES: Record<string, string> = {
  terrain: 'un terrain',
  immeuble: 'un bâtiment',
  machine: 'des machines',
  mobilier: 'du mobilier',
  vehicule: 'une camionnette',
  licence: "une licence de logiciel utilisée pendant quatre ans",
  stock: 'un stock de marchandises',
  clients: 'des factures que les clients doivent payer dans les 30 jours',
  pret: "un prêt accordé à un partenaire, remboursable dans cinq mois",
  terme: 'une somme placée sur un compte à terme pour six mois',
  banque: 'un compte à vue en banque',
  caisse: "de l'argent en caisse",
  emprunt: 'un emprunt bancaire à rembourser dans huit ans',
  creditCourt: 'un crédit bancaire à rembourser dans dix mois',
  fournisseurs: 'des factures de fournisseurs à payer',
  impots: 'des impôts à payer',
  onss: 'des cotisations ONSS à payer',
  salaires: 'des salaires à payer',
};

const posteDe = (cle: string): CompteUtilise => POSTES[cle as ClePoste];
const total = (ouverture: Resolution['ouverture'], actif: boolean) =>
  ouverture.reduce((somme, { cle, montant }) => {
    const estActif = RUBRIQUES[posteDe(cle).rubrique!].cote === 'actif';
    return estActif === actif ? somme + montant : somme;
  }, 0);

function situation(alea: Alea, cles: ClePoste[]) {
  const ouverture = cles.map((cle) => ({ cle: cle as string, montant: alea.montant(...FOURCHETTES[cle]!) }));
  ouverture.push({ cle: 'capital', montant: total(ouverture, true) - total(ouverture, false) });
  return ouverture;
}

/* ---------- Trouver le capital ---------- */

const capital: Modele = {
  ...commun,
  id: 'bilan-capital',
  titre: 'Retrouver le capital',
  description: "Calcule le total de l'actif, le total des dettes, puis le capital.",
  categorie: 'cible',
  chapitreIds: ['bilan'],
  competences: ['bilan-calculer-capital', 'bilan-expliquer-egalite'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const actif = (['immeuble', 'machine', 'mobilier', 'stock', 'clients'] as ClePoste[]).slice(5 - 2 - difficulte);
    const dettes = (['emprunt', 'fournisseurs', 'impots', 'salaires'] as ClePoste[]).slice(0, difficulte + 1);
    const cles: ClePoste[] = [...actif, 'banque', 'caisse', ...(difficulte === 1 ? dettes.slice(1) : dettes)];
    // Un petit patrimoine ne finance pas un gros emprunt : le premier niveau n'en contient donc pas.
    if (difficulte > 1 && !cles.includes('immeuble')) cles.unshift('immeuble');
    const ouverture = situation(alea, cles);
    const connus = ouverture.filter((o) => o.cle !== 'capital');
    const entreprise = alea.choisir(ENTREPRISES);
    const [sommeActif, sommeDettes] = [total(connus, true), total(connus, false)];
    return {
      enonce: [
        texte(`Le patrimoine ${deEntreprise(entreprise.nom)} comprend :`),
        liste(alea.melanger(connus).map(({ cle, montant }) => `${PHRASES[cle]} : ${euros(montant)}`)),
        texte("Calcule le total de l'actif, le total des dettes et le capital."),
      ],
      consigne: "On te donne tout ce que l'entreprise possède et tout ce qu'elle doit. Il manque ce que les propriétaires ont apporté.",
      methode: [
        "Sépare d'abord ce que l'entreprise possède (ou qu'on lui doit) de ce qu'elle doit elle-même.",
        "Additionne l'actif d'un côté, les dettes de l'autre, sans mélanger les deux.",
        "L'actif est financé par les dettes et par le capital. Le capital est donc ce qui manque pour arriver au total de l'actif.",
      ],
      duree: 5 + difficulte * 3,
      resolution: {
        ...VIDE,
        questions: [
          { id: 'total-actif', intitule: "Total de l'actif", attendu: sommeActif, competence: 'bilan-expliquer-egalite', explication: `On additionne ce que l'entreprise possède et ce qu'on lui doit : ${connus.filter(({ cle }) => total([{ cle, montant: 1 }], true)).map((c) => ecrireMontant(c.montant)).join(' + ')} = ${euros(sommeActif)}.` },
          { id: 'total-dettes', intitule: 'Total des dettes', attendu: sommeDettes, competence: 'bilan-expliquer-egalite', explication: `On additionne ce que l'entreprise doit à des tiers : ${connus.filter(({ cle }) => total([{ cle, montant: 1 }], false)).map((c) => ecrireMontant(c.montant)).join(' + ')} = ${euros(sommeDettes)}.` },
          { id: 'capital', intitule: 'Capital', attendu: sommeActif - sommeDettes, competence: 'bilan-calculer-capital', formule: [{ question: 'total-actif', signe: 1 }, { question: 'total-dettes', signe: -1 }], explication: `Capital = total de l'actif − total des dettes = ${ecrireMontant(sommeActif)} − ${ecrireMontant(sommeDettes)} = ${euros(sommeActif - sommeDettes)}.` },
        ],
      },
    };
  },
};

/* ---------- Construire un bilan ---------- */

const construire: Modele = {
  ...commun,
  id: 'bilan-construire',
  titre: 'Construire un bilan',
  description: "Dresse le bilan complet d'une entreprise à partir de la description de son patrimoine.",
  categorie: 'cible',
  chapitreIds: ['bilan'],
  competences: ['bilan-construire-complet', 'bilan-classer-actif', 'bilan-classer-passif', 'bilan-calculer-capital'],
  difficultes: [1, 2, 3, 4],
  generer(alea, difficulte) {
    const cles: ClePoste[] = (
      [
        ['machine', 'stock', 'banque', 'fournisseurs'],
        ['immeuble', 'machine', 'stock', 'clients', 'banque', 'caisse', 'emprunt', 'fournisseurs'],
        ['terrain', 'immeuble', 'machine', 'stock', 'clients', 'terme', 'banque', 'caisse', 'emprunt', 'creditCourt', 'fournisseurs', 'impots'],
        ['immeuble', 'licence', 'machine', 'stock', 'clients', 'pret', 'terme', 'banque', 'caisse', 'emprunt', 'fournisseurs', 'onss', 'salaires'],
      ] as ClePoste[][]
    )[difficulte - 1]!;
    let ouverture = situation(alea, cles);
    const entreprise = alea.choisir(ENTREPRISES);
    const intrus: Intrus[] = [];
    let elements = alea.melanger(ouverture.filter((o) => o.cle !== 'capital')).map(({ cle, montant }) => `${PHRASES[cle]} : ${euros(montant)}`);
    const comptes = postes(...cles, 'capital');
    const complements: Bloc[] = [];
    if (difficulte >= 3) {
      const montant = alea.montant(260_000, 420_000, 5000);
      intrus.push({
        cle: 'maison',
        intitule: 'Maison privée',
        alias: ['maison', 'maison particulière', 'habitation privée'],
        montant,
        explication: "Cette maison appartient au propriétaire à titre privé. Le bilan ne montre que le patrimoine de l'entreprise.",
      });
      complements.push(texte(`Le propriétaire possède aussi, à titre privé, une maison estimée à ${euros(montant)}.`));
    }
    if (difficulte === 4) {
      // Une camionnette achetée et payée à moitié : le bien entier à l'actif, la dette au passif.
      const moitie = alea.montant(7000, 15_000, 500);
      comptes.push(POSTES.vehicule, {
        ...POSTES.fournisseurs,
        cle: 'detteVehicule',
        intitule: 'Solde à payer sur la camionnette',
        alias: ['solde camionnette', 'dette camionnette', 'dette garage'],
        explication: "La moitié impayée de la camionnette est une dette, à régler dans les trois mois : elle est à un an au plus.",
      });
      ouverture = [
        ...ouverture.filter((o) => o.cle !== 'capital'),
        { cle: 'vehicule', montant: moitie * 2 },
        { cle: 'detteVehicule', montant: moitie },
        { cle: 'capital', montant: ouverture.at(-1)!.montant + moitie },
      ];
      complements.unshift(texte(`Elle vient d'acheter une camionnette de ${euros(moitie * 2)}. Elle en a déjà payé la moitié ; le reste est à payer au garage dans trois mois.`));
    }
    elements = elements.map((e) => maj(e));
    return {
      enonce: [
        texte(`${maj(entreprise.nom)} te donne la description de son patrimoine au 31/12/n :`),
        liste(elements),
        ...complements,
        texte("Présente son bilan complet : classe les postes par rubrique, retrouve le capital et indique le total de chaque côté."),
      ],
      consigne: "Tu dois présenter un bilan en deux colonnes, avec les postes rangés par rubrique. Le montant du capital n'est pas donné : à toi de le retrouver.",
      methode: [
        "Relève chaque élément de l'énoncé et coche-le dès que tu l'as utilisé.",
        "Vérifie que chaque élément appartient bien à l'entreprise, puis place-le à l'actif ou au passif.",
        "Range l'actif en immobilisé et circulant, puis les dettes selon leur échéance : plus d'un an, ou un an au plus.",
        "Additionne l'actif, additionne les dettes, puis cherche le capital par différence.",
      ],
      duree: 8 + difficulte * 5,
      resolution: { ...VIDE, comptes, ouverture, aCalculer: 'capital', intrus, travaux: ['bilan'], competencesBilan: COMPETENCES_BILAN },
    };
  },
};

/* ---------- Opérations ---------- */

interface TypeOperation {
  id: string;
  /** Opération qui change le résultat (charge ou produit). */
  productive?: boolean;
  montant: [number, number, number];
  lignes: [ClePoste, Sens][];
  /** Compte dont le solde doit rester suffisant après l'opération. */
  preleve?: ClePoste;
  enonce: (montant: string, alea: Alea) => string;
  libelle: string;
  explication: string;
}
const OPERATIONS: TypeOperation[] = [
  { id: 'retrait', montant: [400, 1400, 50], lignes: [['caisse', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `Retrait de ${m} à la banque pour alimenter la caisse.`, libelle: 'Retrait pour la caisse', explication: "La caisse reçoit l'argent : elle augmente, au débit. La banque diminue d'autant, au crédit. Le total de l'actif ne change pas." },
  { id: 'versement', montant: [300, 900, 50], lignes: [['banque', 'D'], ['caisse', 'C']], preleve: 'caisse', enonce: (m) => `Versement de ${m} de la caisse sur le compte en banque.`, libelle: 'Versement en banque', explication: "La banque reçoit l'argent : elle augmente, au débit. La caisse diminue, au crédit." },
  { id: 'achat-mobilier', montant: [1500, 9500, 50], lignes: [['mobilier', 'D'], ['fournisseurs', 'C']], enonce: (m, a) => `Achat à crédit de mobilier de bureau chez ${a.choisir(['Meubilux', 'Bureau Plus', 'Déco Pro'])} : ${m}. Facture n° ${a.entier(11, 98)}.`, libelle: 'Achat de mobilier à crédit', explication: "Le mobilier augmente, au débit. Rien n'est encore payé : c'est la dette envers le fournisseur qui augmente, au crédit. La banque ne bouge pas." },
  { id: 'achat-machine', montant: [2500, 9000, 100], lignes: [['machine', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `Achat d'une machine payée immédiatement par virement : ${m}.`, libelle: "Achat d'une machine au comptant", explication: "La machine augmente l'actif immobilisé, au débit. Elle est payée tout de suite : la banque diminue, au crédit." },
  { id: 'paiement-fournisseur', montant: [600, 3800, 10], lignes: [['fournisseurs', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `Paiement par virement d'une facture due à un fournisseur : ${m}.`, libelle: "Paiement d'un fournisseur", explication: "La dette diminue : un compte de passif diminue au débit. La banque paie : elle diminue au crédit. La charge ou l'achat a déjà été inscrit à la réception de la facture." },
  { id: 'client-banque', montant: [500, 2400, 10], lignes: [['banque', 'D'], ['clients', 'C']], preleve: 'clients', enonce: (m, a) => `Le client ${a.choisir(['Dupont', 'Leroy', 'Maes', 'Gilles'])} paie par virement une facture de ${m}.`, libelle: "Paiement d'un client par banque", explication: "La banque augmente, au débit. Le client ne doit plus cette somme : la créance diminue, au crédit." },
  { id: 'client-caisse', montant: [150, 900, 10], lignes: [['caisse', 'D'], ['clients', 'C']], preleve: 'clients', enonce: (m, a) => `Le client ${a.choisir(['Janssens', 'Noël', 'Petit', 'Lemaire'])} paie en espèces une facture de ${m}.`, libelle: "Paiement d'un client en espèces", explication: "La caisse augmente, au débit. La créance sur le client diminue, au crédit." },
  { id: 'remboursement', montant: [1000, 5000, 100], lignes: [['emprunt', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `Remboursement par virement d'une partie de l'emprunt bancaire : ${m}.`, libelle: "Remboursement de l'emprunt", explication: "La dette diminue : l'emprunt, un compte de passif, est débité. La banque diminue, au crédit." },
  { id: 'nouvel-emprunt', montant: [10_000, 24_000, 500], lignes: [['banque', 'D'], ['emprunt', 'C']], enonce: (m) => `Obtention d'un nouvel emprunt sur six ans, versé sur le compte en banque : ${m}.`, libelle: 'Nouvel emprunt', explication: "L'argent arrive en banque, au débit. L'entreprise devra le rembourser : la dette augmente, au crédit." },
  { id: 'apport', montant: [5000, 20_000, 500], lignes: [['banque', 'D'], ['capital', 'C']], enonce: (m) => `Les propriétaires apportent ${m} de plus, versés sur le compte en banque.`, libelle: 'Apport des propriétaires', explication: "L'argent arrive en banque, au débit. Il vient des propriétaires : le capital augmente, au crédit." },
  { id: 'loyer', productive: true, montant: [700, 2300, 10], lignes: [['services', 'D'], ['fournisseurs', 'C']], enonce: (m) => `Réception de la facture de loyer du mois : ${m}. Elle sera payée le mois prochain.`, libelle: 'Loyer du mois', explication: "Le loyer est une charge : elle s'inscrit au débit dès la réception de la facture. Il n'est pas encore payé : la dette envers le fournisseur augmente, au crédit." },
  { id: 'publicite', productive: true, montant: [200, 1100, 10], lignes: [['services', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `Publicité dans un journal local, payée aussitôt par virement : ${m}.`, libelle: 'Publicité', explication: "La publicité est une charge, au débit. Elle est payée tout de suite : la banque diminue, au crédit." },
  { id: 'interets', productive: true, montant: [150, 900, 10], lignes: [['interets', 'D'], ['banque', 'C']], preleve: 'banque', enonce: (m) => `La banque prélève les intérêts de l'emprunt : ${m}.`, libelle: "Intérêts de l'emprunt", explication: "Les intérêts sont une charge financière, au débit. Ils ne diminuent pas l'emprunt lui-même. La banque diminue, au crédit." },
  { id: 'prestation-credit', productive: true, montant: [2500, 9500, 10], lignes: [['clients', 'D'], ['prestations', 'C']], enonce: (m, a) => `Facture envoyée à un client pour un travail terminé : ${m}. Facture n° ${a.entier(101, 480)}, payable à 30 jours.`, libelle: 'Prestation facturée', explication: "Le client doit cette somme : la créance augmente, au débit. Le travail réalisé est un produit, au crédit, même si l'argent n'est pas encore reçu." },
  { id: 'prestation-caisse', productive: true, montant: [200, 1200, 10], lignes: [['caisse', 'D'], ['prestations', 'C']], enonce: (m) => `Petit travail réalisé et encaissé en espèces : ${m}.`, libelle: 'Prestation au comptant', explication: "La caisse augmente, au débit. Le travail réalisé est un produit, au crédit." },
];
const DEPART: ClePoste[] = ['immeuble', 'machine', 'mobilier', 'clients', 'banque', 'caisse', 'emprunt', 'fournisseurs'];

function tirerOperations(alea: Alea, nombre: number, choix: { productives: number; competence: string; depart: Resolution['ouverture'] }) {
  const [oui, non] = [OPERATIONS.filter((o) => o.productive), OPERATIONS.filter((o) => !o.productive)];
  const types = alea.melanger([...alea.melanger(oui).slice(0, choix.productives), ...alea.melanger(non).slice(0, nombre - choix.productives)]);
  const disponibles = new Map(choix.depart.map((o) => [o.cle, o.montant]));
  const operations: OperationComptable[] = [];
  let jour = 2;
  for (const type of types) {
    const montant = alea.montant(...type.montant);
    if (type.preleve && (disponibles.get(type.preleve) ?? 0) < montant) continue;
    for (const [cle, sens] of type.lignes) {
      if (['banque', 'caisse', 'clients'].includes(cle)) disponibles.set(cle, (disponibles.get(cle) ?? 0) + (sens === 'D' ? montant : -montant));
    }
    jour += alea.entier(1, 3);
    operations.push({
      id: type.id,
      numero: String(operations.length + 1),
      date: `${String(jour).padStart(2, '0')}/01`,
      libelle: type.libelle,
      enonce: type.enonce(euros(montant), alea),
      lignes: type.lignes.map(([cle, sens]): LigneEcriture => ({ cle, sens, montant })),
      explication: type.explication,
      competence: type.productive ? 'journal-charges-produits' : choix.competence,
    });
  }
  return operations;
}
const blocOperations = (operations: OperationComptable[]): Bloc =>
  liste(operations.map((o) => `**(${o.numero})** ${o.date} : ${o.enonce}`));

function blocSituation(titre: string, ouverture: Resolution['ouverture']): Bloc {
  const cote = (nom: 'actif' | 'passif') =>
    (Object.keys(RUBRIQUES) as CleRubrique[])
      .filter((r) => RUBRIQUES[r].cote === nom)
      .map((r) => ({
        intitule: RUBRIQUES[r].intitule,
        lignes: ouverture
          .filter((o) => posteDe(o.cle).rubrique === r)
          .map((o) => ({ intitule: posteDe(o.cle).intitule, montant: o.montant / 100 })),
      }))
      .filter((r) => r.lignes.length > 0);
  return { type: 'bilan', titre, actif: cote('actif'), passif: cote('passif') };
}
const comptesDe = (ouverture: Resolution['ouverture'], operations: OperationComptable[]) =>
  postes(...([...new Set([...ouverture.map((o) => o.cle), ...operations.flatMap((o) => o.lignes.map((l) => l.cle))])] as ClePoste[]));

const SANS_TVA = texte('On ne tient pas compte de la TVA.');
const METHODE_ECRITURE = [
  "Pour chaque opération, cherche les deux comptes qui bougent. Demande-toi ce que l'entreprise reçoit et ce qu'elle donne ou doit.",
  "Pour chacun, demande-toi s'il augmente ou diminue.",
  "Un compte d'actif ou de charge augmente au débit. Un compte de passif ou de produit augmente au crédit.",
  'Vérifie que le total du débit est égal au total du crédit pour chaque opération.',
];

const enregistrer: Modele = {
  ...commun,
  id: 'comptes-enregistrer',
  titre: 'Enregistrer des opérations dans les comptes en T',
  description: 'Ouvre les comptes, enregistre les opérations, puis calcule les soldes.',
  categorie: 'cible',
  chapitreIds: ['comptes'],
  competences: ['comptes-debiter-crediter', 'comptes-ouvrir', 'comptes-calculer-solde'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const cles: ClePoste[] = difficulte === 1 ? ['mobilier', 'clients', 'banque', 'caisse', 'fournisseurs'] : DEPART;
    const ouverture = situation(alea, cles);
    const toutes = tirerOperations(alea, 12, { productives: 0, competence: 'comptes-debiter-crediter', depart: ouverture });
    // Au premier niveau, seuls les comptes déjà ouverts servent.
    const operations = renumeroter(
      toutes.filter((o) => difficulte > 1 || o.lignes.every((l) => cles.includes(l.cle as ClePoste))).slice(0, 1 + difficulte * 2),
    );
    const entreprise = alea.choisir(ENTREPRISES);
    return {
      enonce: [
        texte(`Voici la situation ${deEntreprise(entreprise.nom)} au 01/01/n.`),
        blocSituation('Bilan au 01/01/n (en €)', ouverture),
        texte("Opérations du mois de janvier (l'ouverture des comptes porte le numéro **0**) :"),
        blocOperations(operations),
        SANS_TVA,
        texte('**Travail demandé :** ouvre un compte en T par poste, enregistre les opérations avec leur numéro, puis indique le solde de chaque compte (SD ou SC).'),
      ],
      consigne: "Il faut un compte en T par poste du bilan. Tu y inscris d'abord le montant de départ, puis chaque opération, et tu termines par le solde.",
      methode: [
        "Ouvre les comptes : un poste d'actif commence au débit, un poste de passif commence au crédit. Note (0) devant ces montants.",
        ...METHODE_ECRITURE,
        'Pour le solde, additionne chaque côté puis fais la différence. Si le débit est le plus grand, le solde est débiteur (SD) ; sinon, il est créditeur (SC).',
      ],
      duree: 10 + operations.length * 3,
      resolution: { ...VIDE, comptes: comptesDe(ouverture, operations), ouverture, operations, travaux: ['comptes'], competenceSolde: 'comptes-calculer-solde' },
    };
  },
};

function renumeroter(operations: OperationComptable[]) {
  return operations.map((o, i) => ({ ...o, numero: String(i + 1) }));
}

/* ---------- Calculer un solde ---------- */

const SOLDE = ['Solde débiteur (SD)', 'Solde créditeur (SC)', 'Compte soldé'] as const;

const calculerSolde: Modele = {
  ...commun,
  id: 'comptes-solde',
  titre: "Déterminer le solde d'un compte",
  description: 'Calcule le solde de plusieurs comptes et précise s’il est débiteur ou créditeur.',
  categorie: 'cible',
  chapitreIds: ['comptes'],
  competences: ['comptes-calculer-solde'],
  difficultes: [1, 2, 3],
  generer(alea, difficulte) {
    const cles = alea.melanger(['banque', 'clients', 'fournisseurs', 'caisse', 'emprunt'] as ClePoste[]).slice(0, 1 + difficulte);
    const enonce: Bloc[] = [texte('Voici les montants inscrits dans plusieurs comptes. Pour chacun, calcule le solde et indique son sens.')];
    const questions: Question[] = [];
    for (const cle of cles) {
      const compte = POSTES[cle];
      const normal = sensNormal(compte);
      const depart = alea.montant(6000, 15_000, 10);
      const lignes: { sens: Sens; montant: number }[] = [{ sens: normal, montant: depart }];
      let reste = depart;
      for (let i = 0; i < 1 + difficulte; i++) {
        const baisse = i % 2 === 0;
        const montant = alea.montant(500, 2400, 10);
        if (baisse && montant >= reste) continue;
        reste += baisse ? -montant : montant;
        lignes.push({ sens: baisse === (normal === 'D') ? 'C' : 'D', montant });
      }
      // Au dernier niveau, un compte peut être entièrement soldé.
      const solder = difficulte === 3 && cle === cles.at(-1);
      if (solder) lignes.push({ sens: normal === 'D' ? 'C' : 'D', montant: reste });
      const [debits, credits] = (['D', 'C'] as Sens[]).map((s) => lignes.filter((l) => l.sens === s).map((l) => l.montant)) as [number[], number[]];
      const valeur = solde(lignes);
      const somme = (n: number[]) => n.reduce((a, b) => a + b, 0);
      enonce.push({
        type: 'tableau',
        legende: compte.intitule,
        entetes: ['Débit', 'Crédit'],
        lignes: Array.from({ length: Math.max(debits.length, credits.length) }, (_, i) => [debits, credits].map((c) => (c[i] === undefined ? '' : ecrireMontant(c[i])))),
      });
      const explication = `Total du débit : ${euros(somme(debits))}. Total du crédit : ${euros(somme(credits))}. ${valeur === 0 ? 'Les deux totaux sont égaux : le compte est soldé.' : `La différence est de ${euros(Math.abs(valeur))} et le ${valeur > 0 ? 'débit' : 'crédit'} est le plus grand : le solde est ${valeur > 0 ? 'débiteur' : 'créditeur'}.`}`;
      questions.push(
        { id: `solde-montant-${cle}`, intitule: `${compte.intitule} : montant du solde`, attendu: Math.abs(valeur), explication, competence: 'comptes-calculer-solde' },
        { id: `solde-sens-${cle}`, intitule: `${compte.intitule} : sens du solde`, choix: [...SOLDE], attendu: [valeur > 0 ? SOLDE[0] : valeur < 0 ? SOLDE[1] : SOLDE[2]], explication, competence: 'comptes-calculer-solde' },
      );
    }
    return {
      enonce,
      consigne: "Pour chaque compte, tu dois donner deux réponses : la différence entre les deux colonnes, et le côté qui l'emporte. Écris 0 si le compte est soldé.",
      methode: ['Additionne les montants du débit.', 'Additionne les montants du crédit.', 'Fais la différence. Le côté dont le total est le plus grand donne le sens du solde.'],
      duree: 5 + difficulte * 3,
      resolution: { ...VIDE, questions },
    };
  },
};

/* ---------- Journal, grand livre et cycle complet ---------- */

const passer: Modele = {
  ...commun,
  id: 'journal-passer',
  titre: 'Passer des écritures au journal',
  description: "Enregistre des opérations au livre-journal, avec les numéros de comptes du PCMN.",
  categorie: 'cible',
  chapitreIds: ['livre-journal'],
  competences: ['journal-passer-ecriture', 'journal-charges-produits'],
  difficultes: [1, 2, 3, 4],
  generer(alea, difficulte) {
    const nombre = [3, 5, 6, 8][difficulte - 1]!;
    const productives = [0, 1, 3, 5][difficulte - 1]!;
    const depart = situation(alea, DEPART);
    const operations = renumeroter(tirerOperations(alea, nombre + 3, { productives, competence: 'journal-passer-ecriture', depart }).slice(0, nombre));
    const entreprise = alea.choisir(ENTREPRISES);
    return {
      enonce: [
        texte(`Voici les opérations ${deEntreprise(entreprise.nom)} en janvier :`),
        blocOperations(operations),
        SANS_TVA,
        texte('**Travail demandé :** passe les écritures au livre-journal, avec le numéro et le nom des comptes.'),
      ],
      consigne: "Chaque opération devient une écriture : au moins une ligne au débit et une ligne au crédit, pour le même total.",
      methode: [...METHODE_ECRITURE, "Cherche ensuite le numéro de chaque compte dans le PCMN. Commence par la classe : 1 à 5 pour le bilan, 6 pour les charges, 7 pour les produits."],
      duree: 5 + operations.length * 3,
      resolution: { ...VIDE, comptes: comptesDe([], operations), operations, travaux: ['journal'], numerosExiges: true },
    };
  },
};

function cycle(alea: Alea, nombre: number, productives: number, travaux: Resolution['travaux']): ContenuGenere {
  const ouverture = situation(alea, DEPART);
  const operations = renumeroter(tirerOperations(alea, nombre + 3, { productives, competence: 'journal-passer-ecriture', depart: ouverture }).slice(0, nombre));
  const entreprise = alea.choisir(ENTREPRISES);
  const bilan = travaux.includes('bilan');
  const resolution: Resolution = {
    ...VIDE,
    comptes: comptesDe(ouverture, operations),
    ouverture,
    operations,
    travaux,
    competencesBilan: bilan ? { classer: COMPETENCES_BILAN.classer, calculer: 'comptes-bilan-final', construire: 'comptes-bilan-final' } : undefined,
    competenceSolde: 'comptes-calculer-solde',
    numerosExiges: true,
  };
  const avecResultat = [...soldes(resolution).keys()].some((cle) => posteDe(cle).nature !== 'bilan');
  return {
    enonce: [
      texte(`Voici la situation ${deEntreprise(entreprise.nom)} au 01/01/n.`),
      blocSituation('Bilan au 01/01/n (en €)', ouverture),
      texte("Opérations du mois de janvier (l'ouverture des comptes porte le numéro **0**) :"),
      blocOperations(operations),
      texte(`On ne tient pas compte de la TVA${bilan ? ", des amortissements, ni de l'impôt" : ''}.`),
      texte('**Travail demandé :**'),
      liste(
        [
          'Passe les écritures des opérations au livre-journal. L’ouverture ne doit pas être passée au journal.',
          'Reporte-les au grand livre, dans des comptes en T ouverts avec les montants de départ, puis indique les soldes.',
          ...(bilan ? [`Présente le bilan au 31/01/n${avecResultat ? ", avec le résultat de la période dans les capitaux propres" : ''}.`] : []),
        ],
        true,
      ),
    ],
    consigne: "Les étapes s'enchaînent : ce que tu écris au journal se reporte dans les comptes, et les soldes des comptes donnent le bilan.",
    methode: [
      ...METHODE_ECRITURE,
      "Au grand livre, ouvre d'abord chaque compte avec son montant de départ, puis reporte chaque ligne du journal du même côté, avec le numéro de l'opération.",
      'Calcule le solde de chaque compte : total du plus grand côté moins total de l’autre.',
      ...(bilan ? ["Reporte les soldes des comptes de bilan (classes 1 à 5) au bilan final, dans la bonne rubrique."] : []),
      ...(bilan && avecResultat ? ['Le résultat est la différence entre les produits (classe 7) et les charges (classe 6). Un bénéfice augmente les capitaux propres, une perte les diminue.'] : []),
    ],
    duree: 15 + operations.length * (bilan ? 6 : 5),
    competences: ['journal-passer-ecriture', ...(productives > 0 ? ['journal-charges-produits'] : []), 'comptes-ouvrir', 'journal-reporter-grand-livre', 'comptes-calculer-solde', ...(bilan ? ['comptes-bilan-final'] : [])],
    resolution,
  };
}

const grandLivre: Modele = {
  ...commun,
  id: 'journal-grand-livre',
  titre: 'Du journal au grand livre',
  description: 'Passe les écritures, reporte-les dans les comptes en T et calcule les soldes.',
  categorie: 'combine',
  chapitreIds: ['comptes', 'livre-journal'],
  competences: ['journal-passer-ecriture', 'journal-reporter-grand-livre', 'comptes-ouvrir', 'comptes-calculer-solde'],
  difficultes: [2, 3, 4],
  generer: (alea, difficulte) => cycle(alea, 2 + difficulte, [0, 1, 3][difficulte - 2]!, ['journal', 'comptes']),
};

/* ---------- Longue synthèse avec documents ---------- */

/** Montant d'un document : il ne se coupe jamais en fin de ligne. */
const chiffres = (montant: number) => ecrireMontant(montant).replace(/\s/g, '\u00a0');

/** Ce que l'extrait de compte indique pour chaque mouvement bancaire. */
const COMMUNICATIONS: Record<string, string> = {
  retrait: 'Retrait au guichet pour alimenter la caisse',
  versement: "Versement d'espèces venant de la caisse",
  'achat-machine': "Virement à Outillage Service : achat d'une machine-outil",
  'paiement-fournisseur': "Virement à un fournisseur : facture déjà enregistrée, payée aujourd'hui",
  'client-banque': "Virement reçu d'un client : paiement de sa facture",
  remboursement: "Remboursement d'une partie de l'emprunt bancaire",
  'nouvel-emprunt': 'Versement par la banque du nouvel emprunt, à rembourser en six ans',
  apport: 'Virement des propriétaires : apport de capital supplémentaire',
  publicite: 'Virement au journal local : publicité du mois',
  interets: "Prélèvement des intérêts de l'emprunt",
};
const FACTURES: Record<string, { recue: boolean; tiers: string; objet: string }> = {
  loyer: { recue: true, tiers: 'Immobilière du Parc', objet: 'Loyer de janvier' },
  'achat-mobilier': { recue: true, tiers: 'Bureau Plus', objet: 'Bureaux et chaises, livrés' },
  'prestation-credit': { recue: false, tiers: 'Client Lambert', objet: 'Travail réalisé et terminé' },
};
const EXTRAIT_MAX = 5;

/** Sort les montants de l'énoncé : l'étudiant les cherche dans les factures et l'extrait de compte. */
function documenter(entreprise: string, ouverture: Resolution['ouverture'], operations: OperationComptable[], alea: Alea) {
  const annexes: Annexe[] = [];
  const mouvements: string[][] = [];
  const enonces = operations.map((o) => {
    const montant = o.lignes[0]!.montant;
    const facture = FACTURES[o.id];
    if (facture) {
      const numero = `${facture.recue ? 'R' : 'V'}-${alea.entier(101, 980)}`;
      const titre = `Facture ${numero}`;
      annexes.push({
        id: `facture-${o.id}`,
        titre,
        genre: 'facture',
        pages: [
          [
            texte(`**${facture.recue ? facture.tiers : maj(entreprise)}**`),
            texte(`Facture n° ${numero}, du ${o.date}/n`),
            texte(`Adressée à : ${facture.recue ? entreprise : facture.tiers}`),
            { type: 'tableau', legende: 'Détail de la facture', entetes: ['Description', 'Montant (€)'], lignes: [[facture.objet, chiffres(montant)], ['Total à payer', chiffres(montant)]] },
            texte('Payable à 30 jours. Aucun paiement reçu à la date de la facture.'),
          ],
        ],
      });
      return { ...o, enonce: `${facture.recue ? 'Réception' : 'Envoi'} de la facture ${numero}. Voir l'annexe.` };
    }
    const banque = o.lignes.find((l) => l.cle === 'banque');
    if (!banque) return o;
    mouvements.push([o.date, COMMUNICATIONS[o.id]!, `${banque.sens === 'D' ? '+' : '−'}\u00a0${chiffres(montant)}`]);
    return { ...o, enonce: "Mouvement en banque. Voir l'extrait de compte à cette date." };
  });
  const depart = ouverture.find((o) => o.cle === 'banque')!.montant;
  const pages: Bloc[][] = [];
  for (let i = 0; i < mouvements.length; i += EXTRAIT_MAX) {
    pages.push([
      texte(`**Extrait de compte ${deEntreprise(entreprise)}**, janvier n`),
      ...(i === 0 ? [texte(`Solde au 01/01/n : + ${chiffres(depart)} €`)] : []),
      { type: 'tableau', legende: i === 0 ? 'Mouvements du mois' : 'Mouvements du mois (suite)', entetes: ['Date', 'Communication', 'Montant (€)'], lignes: mouvements.slice(i, i + EXTRAIT_MAX) },
      texte(i + EXTRAIT_MAX < mouvements.length ? "La suite se trouve à la page suivante." : "Fin de l'extrait."),
    ]);
  }
  if (pages.length > 0) annexes.unshift({ id: 'extrait', titre: 'Extrait de compte de janvier', genre: 'extrait', pages });
  return { annexes, operations: enonces };
}

const syntheseLongue: Modele = {
  ...commun,
  id: 'synthese-documents',
  titre: 'Un mois complet à partir des documents',
  description: "Pars d'une balance, de factures et d'un extrait de compte pour arriver au résultat et au bilan final.",
  categorie: 'synthese',
  chapitreIds: ['bilan', 'comptes', 'livre-journal'],
  competences: ['journal-passer-ecriture', 'journal-charges-produits', 'journal-reporter-grand-livre', 'comptes-ouvrir', 'comptes-calculer-solde', 'comptes-bilan-final'],
  difficultes: [5],
  generer(alea) {
    const base = cycle(alea, 14, 5, ['journal', 'comptes', 'bilan']);
    const { ouverture, operations } = base.resolution;
    if (operations.length < 12 || operations.filter((o) => FACTURES[o.id]).length < 2) throw new Error('Mois trop court');
    const entreprise = alea.choisir(ENTREPRISES).nom;
    const { annexes, operations: documentees } = documenter(entreprise, ouverture, operations, alea);
    const lignes = ouverture.map(({ cle, montant }) => {
      const poste = posteDe(cle);
      const debit = sensNormal(poste) === 'D';
      return [poste.intitule, debit ? chiffres(montant) : '', debit ? '' : chiffres(montant)];
    });
    annexes.unshift({
      id: 'balance',
      titre: 'Balance au 01/01/n',
      genre: 'balance',
      pages: [[{ type: 'tableau', legende: `Balance ${deEntreprise(entreprise)} au 01/01/n (en €)`, entetes: ['Compte', 'Solde débiteur', 'Solde créditeur'], lignes }]],
    });
    const somme = (nature: string) => [...soldes(base.resolution)].reduce((t, [cle, s]) => (posteDe(cle).nature === nature ? t + Math.abs(s) : t), 0);
    const [charges, produits] = [somme('charge'), somme('produit')];
    const resultat = produits - charges;
    if (resultat === 0) throw new Error('Résultat nul');
    const sens = ['Bénéfice', 'Perte'];
    const competence = 'journal-charges-produits';
    return {
      ...base,
      annexes,
      enonce: [
        texte(`Tu tiens la comptabilité ${deEntreprise(entreprise)} pour le mois de janvier. Les soldes de départ se trouvent dans la balance, et les montants des opérations dans les factures et l'extrait de compte.`),
        texte("Opérations du mois (l'ouverture des comptes porte le numéro **0**) :"),
        blocOperations(documentees),
        texte("On ne tient pas compte de la TVA, des amortissements, ni de l'impôt."),
        texte('**Travail demandé :**'),
        liste(
          [
            'Passe les écritures des opérations au livre-journal. L’ouverture ne doit pas être passée au journal.',
            'Ouvre les comptes au grand livre avec les soldes de la balance, reporte les écritures, puis indique les soldes.',
            'Calcule le total des charges, le total des produits et le résultat de la période.',
            'Présente le bilan au 31/01/n, avec le résultat de la période dans les capitaux propres.',
          ],
          true,
        ),
      ],
      consigne: "Chaque opération renvoie à un document. Cherche d'abord le montant et la nature de l'opération, puis enchaîne le journal, les comptes, le résultat et le bilan.",
      methode: [
        "Lis la balance : un solde débiteur ouvre le compte au débit, un solde créditeur l'ouvre au crédit.",
        "Pour chaque opération, retrouve la facture ou la ligne de l'extrait qui porte la même date. Un « + » sur l'extrait augmente la banque, un « − » la diminue.",
        ...base.methode,
      ],
      duree: 120,
      resolution: {
        ...base.resolution,
        operations: documentees,
        questions: [
          { id: 'charges', intitule: 'Total des charges de la période', attendu: charges, explication: `On additionne les soldes des comptes de la classe 6 : ${euros(charges)}.`, competence },
          { id: 'produits', intitule: 'Total des produits de la période', attendu: produits, explication: `On additionne les soldes des comptes de la classe 7 : ${euros(produits)}.`, competence },
          { id: 'resultat', intitule: 'Montant du résultat', attendu: Math.abs(resultat), explication: `Produits moins charges : ${euros(produits)} − ${euros(charges)}. La différence est de ${euros(Math.abs(resultat))}.`, competence, formule: resultat > 0 ? [{ question: 'produits', signe: 1 }, { question: 'charges', signe: -1 }] : [{ question: 'charges', signe: 1 }, { question: 'produits', signe: -1 }] },
          { id: 'sens-resultat', intitule: 'Sens du résultat', choix: sens, attendu: [sens[resultat > 0 ? 0 : 1]!], explication: resultat > 0 ? 'Les produits dépassent les charges : c’est un bénéfice.' : 'Les charges dépassent les produits : c’est une perte.', competence },
        ],
      },
    };
  },
};

const cycleComplet: Modele = {
  ...commun,
  id: 'cycle-complet',
  titre: 'Du bilan initial au bilan final',
  description: "Traite un mois complet : journal, grand livre, soldes et bilan final.",
  categorie: 'synthese',
  chapitreIds: ['bilan', 'comptes', 'livre-journal'],
  competences: ['journal-passer-ecriture', 'journal-charges-produits', 'journal-reporter-grand-livre', 'comptes-ouvrir', 'comptes-calculer-solde', 'comptes-bilan-final'],
  difficultes: [4, 5],
  generer: (alea, difficulte) => (difficulte === 4 ? cycle(alea, 6, 0, ['journal', 'comptes', 'bilan']) : cycle(alea, 10, 5, ['journal', 'comptes', 'bilan'])),
};

export const MODELES: readonly Modele[] = [classer, capital, construire, enregistrer, calculerSolde, passer, grandLivre, cycleComplet, syntheseLongue];
export const modeleDe = (id: string) => MODELES.find((m) => m.id === id);
