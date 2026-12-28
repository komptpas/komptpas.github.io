/**
 * Contenu du bureau numérique. Chaque élément garde sa structure (jamais une image) et sa position,
 * en pixels de feuille : le zoom ne modifie aucune de ces valeurs.
 */
export const LARGEUR_FEUILLE = 794;
export const HAUTEUR_FEUILLE = 1123;

export type Papier = 'blanche' | 'quadrillee' | 'lignee';
export interface Feuille {
  id: string;
  papier: Papier;
}

interface Base {
  id: string;
  feuilleId: string;
  x: number;
  y: number;
  largeur: number;
  /** Exclu de la correction à la demande de l'étudiant. */
  brouillon?: boolean;
}

export interface LigneCompte {
  refD: string;
  debit: string;
  refC: string;
  credit: string;
  /** Trait tracé par l'étudiant sous la ligne : clôture manuelle. */
  trait?: 'simple' | 'double';
}
export interface CompteT extends Base {
  type: 'compteT';
  numero: string;
  intitule: string;
  lignes: LigneCompte[];
  /** Traits de clôture tracés : purement graphique. */
  cloture: boolean;
  totalD: string;
  totalC: string;
  solde: string;
  /** Sens indiqué par l'étudiant. */
  sensSolde: '' | 'SD' | 'SC';
}

/** Colonnes comprises par la correction ; une colonne « libre » appartient à l'étudiant. */
export type RoleConnu = 'date' | 'piece' | 'compte' | 'libelle' | 'debit' | 'credit' | 'solde';
export type RoleColonne = RoleConnu | `libre:${string}`;
export interface Colonne {
  role: RoleColonne;
  titre: string;
  largeur: number;
}
export type LigneJournal = Partial<Record<RoleColonne, string>>;
/** Tableau à colonnes modifiables, commun au journal et aux fiches. */
interface Grille {
  colonnes: Colonne[];
  lignes: LigneJournal[];
  /** Hauteur d'une ligne, en pixels de feuille. */
  hauteurLigne?: number;
}
export interface Journal extends Base, Grille {
  type: 'journal';
  titre: string;
}
/** Fiche de compte du grand livre. */
export interface Fiche extends Base, Grille {
  type: 'fiche';
  numero: string;
  intitule: string;
  solde: string;
  sensSolde: CompteT['sensSolde'];
}
/** Structure de journal, sans aucune écriture. */
export interface ModeleJournal {
  id: string;
  nom: string;
  titre: string;
  colonnes: Colonne[];
  nbLignes: number;
  hauteurLigne?: number;
}

export interface LigneBilan {
  genre: 'rubrique' | 'poste' | 'total';
  intitule: string;
  montant: string;
}
export interface Bilan extends Base {
  type: 'bilan';
  titre: string;
  actif: LigneBilan[];
  passif: LigneBilan[];
  /** Titres choisis par l'étudiant pour les deux côtés. */
  titreActif?: string;
  titrePassif?: string;
  largeurMontant?: number;
}

export interface TableauReponses extends Base {
  type: 'reponses';
  valeurs: Record<string, string>;
}

export interface ZoneTexte extends Base {
  type: 'texte';
  texte: string;
}

export type Forme = 'stylo' | 'surligneur' | 'trait' | 'fleche' | 'rectangle' | 'ellipse';
export type Couleur = 'encre' | 'bleu' | 'bordeaux' | 'jaune';
/** Tracé conservé point par point : il se déplace, se redimensionne et s'efface séparément. */
export interface Dessin extends Base {
  type: 'dessin';
  forme: Forme;
  hauteur: number;
  /** Suite x, y de 0 à 10 000, relative au cadre du dessin. */
  points: number[];
  epaisseur: number;
  couleur: Couleur;
}

export type ElementBureau = CompteT | Fiche | Journal | Bilan | TableauReponses | ZoneTexte | Dessin;
export type TypeElement = ElementBureau['type'];

export interface ContenuBureau {
  feuilles: Feuille[];
  elements: ElementBureau[];
}

export type EtatEnonce = 'compact' | 'agrandi' | 'plein' | 'ferme';
export interface Fenetre {
  ouverte: boolean;
  x: number;
  y: number;
}
/** Fenêtre qui se réduit et s'agrandit. */
export interface FenetreReglable extends Fenetre {
  largeur: number;
  hauteur: number;
  reduite?: boolean;
}
/** Document ouvert sur le bureau. Fermé, il garde sa place, sa page et son zoom. */
export interface DocumentOuvert extends FenetreReglable {
  /** « annexe:id » pour l'exercice, « pdf:id » pour un document importé. */
  cle: string;
  page: number;
  zoom: number;
  defilement?: number;
}
export interface VueBureau {
  mode: 'continue' | 'page';
  feuilleId: string;
  zoom: number;
  defilement: { x: number; y: number };
  enonce: { etat: EtatEnonce; x: number; y: number; zoom?: number };
  plan: Fenetre;
  aide: Fenetre;
  calculatrice?: Fenetre & { reduite?: boolean };
  documents?: DocumentOuvert[];
}

/** Réglages choisis par l'étudiant pour ses nouveaux bureaux. */
export interface ReglagesBureau {
  papier: Papier;
  mode: VueBureau['mode'];
}

/** Enregistrement complet du bureau, lié à une tentative ou à des feuilles libres. */
export interface TravailBureau {
  id: string;
  contenu: ContenuBureau;
  vue: VueBureau;
}
