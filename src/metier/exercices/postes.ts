/** Comptes et postes utilisés par les modèles. Les numéros sont contrôlés par les tests avec le PCMN officiel. */
import type { CompteUtilise } from './types';

const poste = (
  cle: string,
  numeros: string[],
  intitule: string,
  rubrique: CompteUtilise['rubrique'],
  explication: string,
  ...alias: string[]
): CompteUtilise => ({ cle, numeros, intitule, alias, nature: 'bilan', rubrique, explication });

const gestion = (cle: string, numeros: string[], intitule: string, nature: 'charge' | 'produit', explication: string, ...alias: string[]): CompteUtilise => ({ cle, numeros, intitule, alias, nature, explication });

const DURABLE = "l'entreprise l'utilise durablement pour travailler : c'est un actif immobilisé.";

export const POSTES = {
  terrain: poste('terrain', ['220', '22'], 'Terrains', 'immobilises', `Le terrain : ${DURABLE}`, 'terrain'),
  immeuble: poste('immeuble', ['221', '22'], 'Constructions', 'immobilises', `Le bâtiment : ${DURABLE}`, 'immeuble', 'bâtiment', 'local', 'atelier', 'terrains et constructions', 'entrepôt'),
  machine: poste('machine', ['23'], 'Installations, machines et outillage', 'immobilises', `Les machines et l'outillage : ${DURABLE}`, 'machine', 'outillage', 'installations', 'IMO', 'matériel'),
  mobilier: poste('mobilier', ['24'], 'Mobilier et matériel roulant', 'immobilises', `Le mobilier et les véhicules : ${DURABLE}`, 'mobilier', 'bureaux', 'camionnette', 'véhicule', 'matériel roulant', 'MMR', 'ordinateur', 'matériel de bureau'),
  vehicule: poste('vehicule', ['24'], 'Matériel roulant', 'immobilises', `La camionnette : ${DURABLE}`, 'camionnette', 'véhicule', 'voiture'),
  licence: poste('licence', ['21'], 'Licence de logiciel', 'immobilises', `La licence : ${DURABLE} C'est une immobilisation incorporelle.`, 'licence', 'logiciel', 'immobilisations incorporelles'),
  stock: poste('stock', ['34'], 'Marchandises', 'circulants', "Les marchandises sont achetées pour être revendues : elles se renouvellent, c'est un actif circulant.", 'stock', 'stock de marchandises'),
  clients: poste('clients', ['400', '40'], 'Clients', 'circulants', "Les clients doivent de l'argent à l'entreprise à court terme : c'est une créance, donc un actif circulant.", 'client', 'créances commerciales', 'créances clients'),
  pret: poste('pret', ['41'], 'Autres créances', 'circulants', "L'entreprise récupérera ce prêt dans l'année : c'est une créance à un an au plus, donc un actif circulant.", 'prêt', 'prêt accordé'),
  terme: poste('terme', ['53'], 'Compte à terme', 'circulants', "L'argent placé à court terme est un placement de trésorerie : c'est un actif circulant.", 'placement', 'placements de trésorerie', 'dépôt à terme'),
  banque: poste('banque', ['55'], 'Banque', 'circulants', "L'argent en banque est disponible tout de suite : c'est un actif circulant.", 'compte à vue', 'compte courant', 'établissements de crédit', 'compte bancaire'),
  caisse: poste('caisse', ['57'], 'Caisse', 'circulants', "L'argent en caisse est disponible tout de suite : c'est un actif circulant.", 'espèces', 'caisse espèces'),
  capital: poste('capital', ['10'], 'Capital', 'propres', "Le capital vient des propriétaires et n'a pas de date de remboursement : ce sont des capitaux propres.", 'capital souscrit', 'apport', 'capital propre', 'fonds propres'),
  emprunt: poste('emprunt', ['17'], 'Établissements de crédit, dette à plus d’un an', 'long', "L'emprunt se rembourse sur plus d'un an : c'est une dette à plus d'un an.", 'emprunt', 'emprunt bancaire', 'crédit bancaire', 'dettes financières', 'dette bancaire', 'établissement de crédit'),
  creditCourt: poste('creditCourt', ['43'], 'Crédit bancaire à court terme', 'court', "Ce crédit doit être remboursé dans l'année : c'est une dette à un an au plus.", 'crédit court terme', 'dette bancaire court terme'),
  fournisseurs: poste('fournisseurs', ['440', '44'], 'Fournisseurs', 'court', "L'entreprise doit payer ses fournisseurs à court terme : c'est une dette à un an au plus.", 'fournisseur', 'dettes commerciales', 'dette commerciale'),
  impots: poste('impots', ['452', '450', '45'], 'Impôts à payer', 'court', "L'impôt est à payer dans l'année : c'est une dette à un an au plus.", 'impôts', 'dettes fiscales', 'impôts et taxes'),
  onss: poste('onss', ['454', '45'], 'ONSS à payer', 'court', "Les cotisations ONSS sont à payer dans l'année : c'est une dette à un an au plus.", 'onss', 'sécurité sociale', 'dettes sociales'),
  salaires: poste('salaires', ['455', '45'], 'Rémunérations à payer', 'court', "Les salaires dus sont à payer tout de suite : c'est une dette à un an au plus.", 'salaires', 'rémunérations', 'dettes salariales'),
  services: {
    cle: 'services',
    numeros: ['61'],
    intitule: 'Services et biens divers',
    alias: ['loyer', 'électricité', 'publicité', 'assurance', 'services', 'téléphone', 'frais'],
    nature: 'charge',
    explication: "L'entreprise consomme un service : c'est une charge, qui s'inscrit au débit.",
  },
  interets: {
    cle: 'interets',
    numeros: ['650', '65'],
    intitule: 'Charges des dettes',
    alias: ['intérêts', 'charges financières', 'intérêt bancaire'],
    nature: 'charge',
    explication: "Les intérêts sont le prix de l'emprunt : c'est une charge financière, au débit.",
  },
  prestations: {
    cle: 'prestations',
    numeros: ['70'],
    intitule: 'Ventes et prestations de services',
    alias: ['ventes', 'prestations', "chiffre d'affaires", 'prestations de services', 'produits'],
    nature: 'produit',
    explication: "L'entreprise gagne de l'argent par son activité : c'est un produit, qui s'inscrit au crédit.",
  },
  /* TVA, personnel */
  achats: gestion('achats', ['604', '60'], 'Achats de marchandises', 'charge', "Les marchandises achetées pour être revendues sont une charge, au débit, pour leur prix hors TVA.", 'achats', 'marchandises'),
  tvaRecuperer: poste('tvaRecuperer', ['411'], 'TVA à récupérer', 'circulants', "L'État doit rendre à l'entreprise la TVA payée sur ses achats : c'est une créance.", 'tva récupérable', 'tva déductible', 'tva sur achats'),
  tvaPayer: poste('tvaPayer', ['451'], 'TVA à payer', 'court', "L'entreprise doit verser à l'État la TVA reçue de ses clients : c'est une dette.", 'tva due', 'tva sur ventes'),
  remunerations: gestion('remunerations', ['620', '62'], 'Rémunérations', 'charge', 'Le salaire brut est une charge, au débit.', 'salaires bruts', 'salaire brut', 'rémunérations et avantages sociaux directs', 'appointements'),
  patronales: gestion('patronales', ['621', '62'], "Cotisations patronales d'assurances sociales", 'charge', "La cotisation de l'employeur s'ajoute au salaire brut : c'est une charge, au débit.", 'cotisations patronales', 'onss patronale', 'charges patronales'),
  precompte: poste('precompte', ['453', '45'], 'Précomptes retenus', 'court', "L'employeur retient le précompte et le doit à l'État : c'est une dette à un an au plus.", 'précompte professionnel', 'précompte'),
  /* Fin d'exercice */
  amortissements: gestion('amortissements', ['6302', '630', '63'], 'Dotations aux amortissements', 'charge', "La perte de valeur de l'année est une charge, au débit.", 'dotation aux amortissements sur immobilisations corporelles', 'dotation'),
  amortMachine: poste('amortMachine', ['2309', '2319', '239'], 'Amortissements actés sur machines', 'immobilises', "Ce compte diminue la valeur des machines sans toucher à leur prix d'achat.", 'amortissements actés', 'amortissements machines'),
  amortMobilier: poste('amortMobilier', ['2409', '249'], 'Amortissements actés sur mobilier', 'immobilises', "Ce compte diminue la valeur du mobilier sans toucher à son prix d'achat.", 'amortissements actés', 'amortissements mobilier'),
  amortVehicule: poste('amortVehicule', ['2419', '2439', '2409', '249'], 'Amortissements actés sur matériel roulant', 'immobilises', "Ce compte diminue la valeur du véhicule sans toucher à son prix d'achat.", 'amortissements actés', 'amortissements véhicule'),
  variationMarchandises: gestion('variationMarchandises', ['6094', '609'], 'Variation des stocks de marchandises', 'charge', "Elle corrige les achats de l'année : une hausse du stock la crédite, une baisse la débite.", 'variation des stocks', 'variation de stock'),
  matieres: poste('matieres', ['300', '30'], 'Matières premières', 'circulants', "Les matières premières servent à fabriquer : c'est un stock, donc un actif circulant.", 'stock de matières premières', 'matières'),
  variationMatieres: gestion('variationMatieres', ['6090', '609'], 'Variation des stocks de matières premières', 'charge', "Elle corrige les achats de l'année : une hausse du stock la crédite, une baisse la débite.", 'variation des matières premières'),
  produitsFinis: poste('produitsFinis', ['330', '33'], 'Produits finis', 'circulants', "Les produits fabriqués et pas encore vendus sont un stock, donc un actif circulant.", 'stock de produits finis'),
  variationFinis: gestion('variationFinis', ['713', '71'], 'Variation des stocks de produits finis', 'produit', "Une hausse des produits finis est un produit, au crédit ; une baisse se note au débit.", 'variation des produits finis'),
  plusValue: gestion('plusValue', ['741', '763', '74'], "Plus-value sur réalisation d'immobilisations corporelles", 'produit', "Le bien est vendu plus cher que sa valeur comptable nette : le gain est un produit.", 'plus-value', 'plus-values sur réalisations courantes'),
  moinsValue: gestion('moinsValue', ['641', '663', '64'], "Moins-value sur réalisation d'immobilisations corporelles", 'charge', "Le bien est vendu moins cher que sa valeur comptable nette : la perte est une charge.", 'moins-value', 'moins-values sur réalisations courantes'),
  douteux: poste('douteux', ['407', '40'], 'Créances douteuses', 'circulants', "Le client risque de ne pas payer : la créance change de compte, mais elle existe toujours.", 'clients douteux', 'client douteux'),
  rvCreances: poste('rvCreances', ['409'], 'Réductions de valeur actées sur créances', 'circulants', 'Ce compte diminue la valeur des créances sans effacer ce que le client doit.', 'réductions de valeur actées'),
  dotationCreances: gestion('dotationCreances', ['634', '63'], 'Réductions de valeur sur créances commerciales', 'charge', 'La perte probable est une charge, au débit. Une reprise se note au crédit du même groupe.', 'dotation aux réductions de valeur', 'reprise de réductions de valeur'),
  perteCreance: gestion('perteCreance', ['642', '64'], 'Moins-value sur réalisation de créances commerciales', 'charge', 'La perte devenue certaine est une charge, pour le montant hors TVA.', 'moins-values sur créances', 'perte sur créance'),
  tvaRegularisee: poste('tvaRegularisee', ['411', '451'], 'TVA à récupérer', 'circulants', "La TVA versée à l'État pour une facture jamais payée peut être récupérée.", 'tva récupérable', 'tva'),
  provisionLitige: poste('provisionLitige', ['164', '16'], 'Provision pour litiges', 'long', "L'entreprise devra sans doute payer, mais elle ne connaît pas encore la somme exacte.", 'provisions pour autres risques et charges', 'provision pour risques et charges'),
  dotationLitige: gestion('dotationLitige', ['638', '662', '63'], 'Provisions pour autres risques et charges', 'charge', "Le risque est né cette année : la charge s'inscrit cette année, au débit.", 'dotation aux provisions', 'dotation provision litige'),
  provisionEntretien: poste('provisionEntretien', ['162', '16'], 'Provision pour grosses réparations et gros entretien', 'long', "L'entreprise prépare une grosse dépense à venir, sans en connaître le montant exact.", 'provision pour grosses réparations', 'provision entretien'),
  dotationEntretien: gestion('dotationEntretien', ['636', '63'], 'Provisions pour grosses réparations et gros entretiens', 'charge', "La dotation est une charge, au débit. L'utilisation ou la reprise se note au crédit du même groupe.", 'dotation aux provisions pour grosses réparations', 'utilisation de provision', 'reprise de provision'),
  detteEchue: poste('detteEchue', ['423', '42'], "Dettes à plus d'un an échéant dans l'année", 'court', "Cette partie de l'emprunt sera payée dans les douze mois : elle devient une dette à un an au plus.", 'dette échéant dans l’année', 'établissements de crédit échéant dans l’année'),
  chargesReporter: poste('chargesReporter', ['490', '49'], 'Charges à reporter', 'circulants', "La charge est déjà payée, mais une partie concerne l'année suivante.", 'charge à reporter'),
  produitsAcquis: poste('produitsAcquis', ['491', '49'], 'Produits acquis', 'circulants', "Le produit est gagné cette année, mais il sera reçu l'année suivante.", 'produit acquis'),
  chargesImputer: poste('chargesImputer', ['492', '49'], 'Charges à imputer', 'court', "La charge concerne cette année, mais elle sera payée l'année suivante.", 'charge à imputer'),
  produitsReporter: poste('produitsReporter', ['493', '49'], 'Produits à reporter', 'court', "Le produit est déjà reçu, mais une partie concerne l'année suivante.", 'produit à reporter'),
  loyersRecus: gestion('loyersRecus', ['746', '74'], 'Loyers reçus', 'produit', "Louer une partie de ses bâtiments rapporte un produit d'exploitation, au crédit.", 'locations', "produits d'exploitation divers"),
  interetsRecus: gestion('interetsRecus', ['751', '75'], 'Produits des actifs circulants', 'produit', "Les intérêts d'un placement sont un produit financier, au crédit.", 'intérêts reçus', 'produits financiers', 'intérêts à recevoir'),
  /* Affectation du résultat */
  reserveLegale: poste('reserveLegale', ['130', '13'], 'Réserve légale', 'propres', "Cette part du bénéfice reste obligatoirement dans l'entreprise.", 'réserves légales'),
  dotationReserve: gestion('dotationReserve', ['6920', '692', '69'], 'Dotation à la réserve légale', 'charge', "C'est un compte d'affectation, au débit : il montre où va le bénéfice.", 'dotation aux réserves'),
  dividendes: poste('dividendes', ['471', '47'], "Dividendes de l'exercice", 'court', "L'entreprise doit cette somme à ses actionnaires : c'est une dette à un an au plus.", 'dividendes', 'dividendes à payer'),
  remunerationCapital: gestion('remunerationCapital', ['694', '69'], 'Rémunération du capital', 'charge', "C'est un compte d'affectation, au débit : il montre la part versée aux actionnaires.", "rémunération de l'apport"),
  beneficeReporte: poste('beneficeReporte', ['140', '14'], 'Bénéfice reporté', 'propres', "Le reste du bénéfice est gardé pour l'année suivante, dans les capitaux propres.", 'report du bénéfice'),
  beneficeAReporter: gestion('beneficeAReporter', ['693', '69'], 'Bénéfice à reporter', 'charge', "C'est un compte d'affectation, au débit : il montre la part gardée pour l'année suivante.", 'report à nouveau'),
  perteReportee: poste('perteReportee', ['141', '14'], 'Perte reportée', 'propres', "La perte ancienne diminue les capitaux propres ; l'absorber la fait disparaître, au crédit.", 'perte reportée au bilan'),
  perteAnterieure: gestion('perteAnterieure', ['690', '69'], "Perte reportée de l'exercice précédent", 'charge', "C'est un compte d'affectation, au débit : le bénéfice sert d'abord à couvrir la perte ancienne.", 'perte reportée exercice précédent'),
} satisfies Record<string, CompteUtilise>;

export type ClePoste = keyof typeof POSTES;
export const postes = (...cles: ClePoste[]): CompteUtilise[] => cles.map((cle) => POSTES[cle]);
