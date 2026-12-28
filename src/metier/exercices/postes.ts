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
} satisfies Record<string, CompteUtilise>;

export type ClePoste = keyof typeof POSTES;
export const postes = (...cles: ClePoste[]): CompteUtilise[] => cles.map((cle) => POSTES[cle]);
