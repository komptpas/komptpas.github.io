/** Actions sur le contenu du bureau : fonctions pures, donc annulables. Aucune ne calcule à la place de l'étudiant. */
import type { Exercice } from '../exercices/types';
import {
  HAUTEUR_FEUILLE,
  LARGEUR_FEUILLE,
  type Bilan,
  type Colonne,
  type ContenuBureau,
  type DocumentOuvert,
  type ElementBureau,
  type Feuille,
  type Fiche,
  type Journal,
  type LigneBilan,
  type LigneCompte,
  type ModeleJournal,
  type Papier,
  type ReglagesBureau,
  type RoleConnu,
  type TravailBureau,
  type TypeElement,
  type VueBureau,
} from './types';

const MARGE = 32;
const ESPACE = 24;
export const LARGEUR_MIN: Record<TypeElement, number> = { compteT: 200, fiche: 300, journal: 320, bilan: 420, reponses: 360, texte: 120, dessin: 1 };
export const COLONNES: Record<RoleConnu, Colonne> = {
  date: { role: 'date', titre: 'Date', largeur: 70 },
  piece: { role: 'piece', titre: 'N° pièce', largeur: 70 },
  compte: { role: 'compte', titre: 'N° compte', largeur: 90 },
  libelle: { role: 'libelle', titre: 'Libellé', largeur: 260 },
  debit: { role: 'debit', titre: 'Débit', largeur: 110 },
  credit: { role: 'credit', titre: 'Crédit', largeur: 110 },
  solde: { role: 'solde', titre: 'Solde', largeur: 110 },
};
/** Colonnes proposées pour chaque tableau. */
export const ROLES: Record<'journal' | 'fiche', RoleConnu[]> = {
  journal: ['date', 'piece', 'compte', 'libelle', 'debit', 'credit'],
  fiche: ['date', 'piece', 'libelle', 'debit', 'credit', 'solde'],
};
const colonnes = (...roles: RoleConnu[]) => roles.map((r) => COLONNES[r]);
const COLONNES_FICHE: Colonne[] = [
  { role: 'date', titre: 'Date', largeur: 46 },
  { role: 'libelle', titre: 'Libellé', largeur: 86 },
  { role: 'debit', titre: 'Débit', largeur: 76 },
  { role: 'credit', titre: 'Crédit', largeur: 76 },
  { role: 'solde', titre: 'Solde', largeur: 76 },
];
export const MODELES_JOURNAL: ModeleJournal[] = [
  { id: 'classique', nom: 'Journal classique', titre: 'Livre-journal', colonnes: colonnes(...ROLES.journal), nbLignes: 10 },
  { id: 'simple', nom: 'Journal simple, sans pièce', titre: 'Livre-journal', colonnes: colonnes('date', 'compte', 'libelle', 'debit', 'credit'), nbLignes: 10 },
  {
    id: 'commente',
    nom: 'Journal avec justification',
    titre: 'Livre-journal',
    colonnes: [...colonnes('date', 'compte', 'libelle'), { role: 'libre:justification', titre: 'Justification', largeur: 170 }, ...colonnes('debit', 'credit')],
    nbLignes: 10,
  },
  { id: 'libre', nom: 'Journal libre', titre: '', colonnes: [{ role: 'libelle', titre: 'Libellé', largeur: 300 }, ...colonnes('debit', 'credit')], nbLignes: 2 },
];

const id = () => crypto.randomUUID();
export const nouvelleFeuille = (papier: Papier = 'blanche'): Feuille => ({ id: id(), papier });
export const ligneCompte = (): LigneCompte => ({ refD: '', debit: '', refC: '', credit: '' });
export const ligneBilan = (genre: LigneBilan['genre'] = 'poste', intitule = ''): LigneBilan => ({ genre, intitule, montant: '' });
const repeter = <T>(n: number, creer: () => T) => Array.from({ length: n }, creer);

type Creation = 'compteT' | 'fiche' | 'journal' | 'bilanSimple' | 'bilanDetaille' | 'bilanLibre' | 'reponses' | 'texte';
export type { Creation };

export function creerElement(creation: Creation, feuilleId: string, modele: ModeleJournal = MODELES_JOURNAL[0]!): ElementBureau {
  const base = { id: id(), feuilleId, x: MARGE, y: MARGE };
  switch (creation) {
    case 'compteT':
      return { ...base, type: 'compteT', largeur: 230, numero: '', intitule: '', lignes: repeter(4, ligneCompte), cloture: false, totalD: '', totalC: '', solde: '', sensSolde: '' };
    case 'fiche':
      return { ...base, type: 'fiche', largeur: 355, numero: '', intitule: '', colonnes: COLONNES_FICHE, lignes: repeter(7, () => ({})), solde: '', sensSolde: '' };
    case 'journal':
      return {
        ...base,
        type: 'journal',
        largeur: LARGEUR_FEUILLE - 2 * MARGE,
        titre: modele.titre,
        colonnes: structuredClone(modele.colonnes),
        lignes: repeter(modele.nbLignes, () => ({})),
        ...(modele.hauteurLigne ? { hauteurLigne: modele.hauteurLigne } : {}),
      };
    case 'bilanLibre':
      return { ...base, type: 'bilan', largeur: LARGEUR_FEUILLE - 2 * MARGE, titre: '', actif: [ligneBilan()], passif: [ligneBilan()] };
    case 'bilanSimple':
      return { ...base, type: 'bilan', largeur: LARGEUR_FEUILLE - 2 * MARGE, titre: 'Bilan', actif: [...repeter(8, () => ligneBilan()), ligneBilan('total', "Total de l'actif")], passif: [...repeter(8, () => ligneBilan()), ligneBilan('total', 'Total du passif')] };
    case 'bilanDetaille': {
      const rubrique = (nom: string, n: number) => [ligneBilan('rubrique', nom), ...repeter(n, () => ligneBilan())];
      return {
        ...base,
        type: 'bilan',
        largeur: LARGEUR_FEUILLE - 2 * MARGE,
        titre: 'Bilan',
        actif: [...rubrique('Actifs immobilisés', 4), ...rubrique('Actifs circulants', 5), ligneBilan('total', "Total de l'actif")],
        passif: [...rubrique('Capitaux propres', 2), ...rubrique("Dettes à plus d'un an", 2), ...rubrique('Dettes à un an au plus', 4), ligneBilan('total', 'Total du passif')],
      };
    }
    case 'reponses':
      return { ...base, type: 'reponses', largeur: LARGEUR_FEUILLE - 2 * MARGE, valeurs: {} };
    case 'texte':
      return { ...base, type: 'texte', largeur: 280, texte: '' };
  }
}

export type Hauteurs = ReadonlyMap<string, number>;
const HAUTEUR_DEFAUT: Record<TypeElement, number> = { compteT: 230, fiche: 290, journal: 380, bilan: 440, reponses: 400, texte: 60, dessin: 0 };
export const hauteurDe = (element: ElementBureau, hauteurs: Hauteurs) => (element.type === 'dessin' ? element.hauteur : (hauteurs.get(element.id) ?? HAUTEUR_DEFAUT[element.type]));

/** Première place libre de la feuille ; `null` si elle est pleine. */
export function placeLibre(contenu: ContenuBureau, element: ElementBureau, feuilleId: string, hauteurs: Hauteurs) {
  const occupes = contenu.elements.filter((e) => e.feuilleId === feuilleId && e.id !== element.id && e.type !== 'dessin');
  const hauteur = hauteurDe(element, hauteurs);
  const ordonnees = [MARGE, ...occupes.map((e) => e.y + hauteurDe(e, hauteurs) + ESPACE)].sort((a, b) => a - b);
  for (const y of ordonnees) {
    if (y + hauteur > HAUTEUR_FEUILLE - MARGE && y !== MARGE) continue;
    for (let x = MARGE; x + element.largeur <= LARGEUR_FEUILLE - MARGE + 1; x += element.largeur + 20) {
      const libre = occupes.every(
        (e) => x + element.largeur <= e.x || x >= e.x + e.largeur || y + hauteur <= e.y || y >= e.y + hauteurDe(e, hauteurs),
      );
      if (libre) return { x, y };
    }
  }
  return null;
}

/** Ajoute l'élément aligné sur la feuille voulue, ou sur la suivante si elle est pleine. */
export function ajouter(contenu: ContenuBureau, element: ElementBureau, hauteurs: Hauteurs): ContenuBureau {
  // Un dessin reste exactement là où il a été tracé.
  if (element.type === 'dessin') return { ...contenu, elements: [...contenu.elements, element] };
  const debut = contenu.feuilles.findIndex((f) => f.id === element.feuilleId);
  for (const feuille of contenu.feuilles.slice(debut)) {
    const place = placeLibre(contenu, element, feuille.id, hauteurs);
    if (place) return { ...contenu, elements: [...contenu.elements, { ...element, feuilleId: feuille.id, ...place }] };
  }
  const feuille = nouvelleFeuille(contenu.feuilles[debut]?.papier);
  return { feuilles: [...contenu.feuilles, feuille], elements: [...contenu.elements, { ...element, feuilleId: feuille.id, x: MARGE, y: MARGE }] };
}

export const modifier = (contenu: ContenuBureau, idElement: string, changements: Partial<ElementBureau>): ContenuBureau => ({
  ...contenu,
  elements: contenu.elements.map((e) => (e.id === idElement ? ({ ...e, ...changements } as ElementBureau) : e)),
});

export const supprimerElements = (contenu: ContenuBureau, ids: readonly string[]): ContenuBureau =>
  contenu.elements.some((e) => ids.includes(e.id)) ? { ...contenu, elements: contenu.elements.filter((e) => !ids.includes(e.id)) } : contenu;

/** Déplace un groupe sans le déformer : c'est le groupe entier qui s'arrête au bord de la feuille. */
export function deplacerElements(contenu: ContenuBureau, ids: readonly string[], dx: number, dy: number): ContenuBureau {
  const groupe = contenu.elements.filter((e) => ids.includes(e.id));
  if (groupe.length === 0) return contenu;
  const droite = Math.max(...groupe.map((e) => e.x + Math.min(e.largeur, 80)));
  const x = Math.round(Math.min(Math.max(dx, -Math.min(...groupe.map((e) => e.x))), LARGEUR_FEUILLE - droite));
  const y = Math.round(Math.max(dy, -Math.min(...groupe.map((e) => e.y))));
  if (x === 0 && y === 0) return contenu;
  return { ...contenu, elements: contenu.elements.map((e) => (ids.includes(e.id) ? { ...e, x: e.x + x, y: e.y + y } : e)) };
}

/** Un élément qui grandit repousse ceux du dessous au lieu de les recouvrir. */
export function repousser(contenu: ContenuBureau, idElement: string, avant: number, apres: number, hauteurs: Hauteurs): ContenuBureau {
  const source = contenu.elements.find((e) => e.id === idElement);
  if (!source || apres <= avant) return contenu;
  const deplaces = new Map<string, number>();
  const file = [{ x: source.x, largeur: source.largeur, bas: source.y + apres, ancienBas: source.y + avant, id: source.id }];
  while (file.length > 0) {
    const bloc = file.shift()!;
    for (const e of contenu.elements) {
      if (e.feuilleId !== source.feuilleId || e.id === bloc.id || e.id === source.id) continue;
      const y = deplaces.get(e.id) ?? e.y;
      if (e.y < bloc.ancienBas - 2 || y >= bloc.bas || e.x >= bloc.x + bloc.largeur || e.x + e.largeur <= bloc.x) continue;
      const hauteur = hauteurDe(e, hauteurs);
      deplaces.set(e.id, bloc.bas + 8);
      if (e.type !== 'dessin') file.push({ x: e.x, largeur: e.largeur, bas: bloc.bas + 8 + hauteur, ancienBas: e.y + hauteur, id: e.id });
    }
  }
  if (deplaces.size === 0) return contenu;
  return { ...contenu, elements: contenu.elements.map((e) => (deplaces.has(e.id) ? { ...e, y: deplaces.get(e.id)! } : e)) };
}

/**
 * Prépare une fiche par compte en T qui n'en a pas encore. Seuls le numéro, le nom et la structure sont repris :
 * l'étudiant reporte lui-même les montants.
 */
export function fichesDepuisComptes(contenu: ContenuBureau, hauteurs: Hauteurs): ContenuBureau {
  const cle = (e: { numero: string; intitule: string }) => `${e.numero.trim()}|${e.intitule.trim().toLowerCase()}`;
  const faites = new Set(contenu.elements.filter((e) => e.type === 'fiche').map(cle));
  let suite = contenu;
  let feuille: string | undefined;
  for (const compte of contenu.elements) {
    if (compte.type !== 'compteT' || compte.brouillon || cle(compte) === '|' || faites.has(cle(compte))) continue;
    faites.add(cle(compte));
    if (!feuille) {
      const nouvelle = nouvelleFeuille(contenu.feuilles.at(-1)?.papier);
      suite = { ...suite, feuilles: [...suite.feuilles, nouvelle] };
      feuille = nouvelle.id;
    }
    suite = ajouter(suite, { ...(creerElement('fiche', feuille) as Fiche), numero: compte.numero, intitule: compte.intitule }, hauteurs);
  }
  return suite;
}

/** Garde la structure d'un journal, jamais ce qui y est écrit. */
export const modeleDepuis = (journal: Journal, nom: string): ModeleJournal => ({
  id: id(),
  nom,
  titre: journal.titre,
  colonnes: structuredClone(journal.colonnes),
  nbLignes: Math.min(journal.lignes.length, 40),
  ...(journal.hauteurLigne ? { hauteurLigne: journal.hauteurLigne } : {}),
});

/** Colle un ou plusieurs éléments. Un groupe garde sa disposition ; sans `feuilleId`, chacun reste sur sa feuille. */
export function collerGroupe(contenu: ContenuBureau, sources: readonly ElementBureau[], feuilleId: string | undefined, hauteurs: Hauteurs): ContenuBureau {
  if (sources.length === 1) return dupliquer(contenu, sources[0]!, feuilleId ?? sources[0]!.feuilleId, hauteurs);
  const ailleurs = feuilleId !== undefined && sources.every((s) => s.feuilleId !== feuilleId);
  const pas = ailleurs ? 0 : 16;
  const copies = sources.map((s) => ({ ...structuredClone(s), id: id(), feuilleId: feuilleId ?? s.feuilleId, x: Math.min(s.x + pas, LARGEUR_FEUILLE - 20), y: s.y + pas }));
  return { ...contenu, elements: [...contenu.elements, ...copies] };
}

/** Range les comptes en T de la feuille en rangées régulières. */
export function alignerComptes(contenu: ContenuBureau, feuilleId: string, hauteurs: Hauteurs): ContenuBureau {
  const comptes = contenu.elements
    .filter((e) => e.type === 'compteT' && e.feuilleId === feuilleId)
    .sort((a, b) => Math.round(a.y / 60) - Math.round(b.y / 60) || a.x - b.x);
  let courant: ContenuBureau = { ...contenu, elements: contenu.elements.filter((e) => !comptes.includes(e)) };
  const places = new Map<string, ElementBureau>();
  for (const compte of comptes) {
    courant = ajouter(courant, compte, hauteurs);
    places.set(compte.id, courant.elements.at(-1)!);
  }
  return { ...courant, elements: contenu.elements.map((e) => places.get(e.id) ?? e) };
}

export function dupliquer(contenu: ContenuBureau, source: ElementBureau, feuilleId: string, hauteurs: Hauteurs): ContenuBureau {
  const copie = { ...structuredClone(source), id: id(), feuilleId };
  if (copie.type === 'dessin') Object.assign(copie, { x: Math.min(copie.x + 14, LARGEUR_FEUILLE - 20), y: copie.y + 14 });
  return ajouter(contenu, copie, hauteurs);
}

export function dupliquerFeuille(contenu: ContenuBureau, feuilleId: string): ContenuBureau {
  const rang = contenu.feuilles.findIndex((f) => f.id === feuilleId);
  const copie = { ...contenu.feuilles[rang]!, id: id() };
  return {
    feuilles: [...contenu.feuilles.slice(0, rang + 1), copie, ...contenu.feuilles.slice(rang + 1)],
    elements: [
      ...contenu.elements,
      // Le tableau de réponses est unique : sa copie rendrait la correction ambiguë.
      ...contenu.elements.filter((e) => e.feuilleId === feuilleId && e.type !== 'reponses').map((e) => ({ ...structuredClone(e), id: id(), feuilleId: copie.id })),
    ],
  };
}

export function deplacerFeuille(contenu: ContenuBureau, feuilleId: string, decalage: 1 | -1): ContenuBureau {
  const feuilles = [...contenu.feuilles];
  const rang = feuilles.findIndex((f) => f.id === feuilleId);
  const cible = rang + decalage;
  if (rang < 0 || cible < 0 || cible >= feuilles.length) return contenu;
  [feuilles[rang], feuilles[cible]] = [feuilles[cible]!, feuilles[rang]!];
  return { ...contenu, feuilles };
}

/** Un bureau garde toujours au moins une feuille. */
export const supprimerFeuille = (contenu: ContenuBureau, feuilleId: string): ContenuBureau =>
  contenu.feuilles.length <= 1
    ? contenu
    : { feuilles: contenu.feuilles.filter((f) => f.id !== feuilleId), elements: contenu.elements.filter((e) => e.feuilleId !== feuilleId) };

const rempli = (...textes: (string | undefined)[]) => textes.some((t) => t?.trim());
/** L'élément contient-il du travail de l'étudiant ? */
export function contientTravail(element: ElementBureau): boolean {
  switch (element.type) {
    case 'compteT':
      return rempli(element.numero, element.intitule, element.totalD, element.totalC, element.solde) || element.lignes.some((l) => rempli(...Object.values(l)));
    case 'fiche':
      return rempli(element.numero, element.intitule, element.solde) || element.lignes.some((l) => rempli(...Object.values(l)));
    case 'journal':
      return element.lignes.some((l) => rempli(...Object.values(l)));
    case 'bilan':
      return [...element.actif, ...element.passif].some((l) => rempli(l.montant) || (l.genre === 'poste' && rempli(l.intitule)));
    case 'reponses':
      return rempli(...Object.values(element.valeurs));
    case 'texte':
      return rempli(element.texte);
    // Un dessin s'efface d'un geste, comme avec une gomme.
    case 'dessin':
      return false;
  }
}

/** Écart entre l'actif et le passif, uniquement à la demande de l'étudiant. */
export function differenceBilan(bilan: Bilan, lire: (saisie: string) => number) {
  const total = (lignes: LigneBilan[]) => lignes.reduce((t, l) => (l.genre === 'poste' ? t + lire(l.montant) : t), 0);
  return total(bilan.actif) - total(bilan.passif);
}

export const REGLAGES_DEFAUT: ReglagesBureau = { papier: 'blanche', mode: 'continue' };
const vueInitiale = (feuilleId: string, { mode }: ReglagesBureau, enonce: boolean): VueBureau => ({
  mode,
  feuilleId,
  zoom: 1,
  defilement: { x: 0, y: 0 },
  enonce: { etat: enonce ? 'agrandi' : 'ferme', x: 12, y: 12 },
  plan: { ouverte: false, x: 120, y: 60 },
  aide: { ouverte: false, x: 160, y: 80 },
});

/** Feuilles libres : un bureau vide, sans énoncé ni correction. */
export function bureauLibre(idBureau: string, reglages: ReglagesBureau): TravailBureau {
  const feuille = nouvelleFeuille(reglages.papier);
  return { id: idBureau, contenu: { feuilles: [feuille], elements: [] }, vue: vueInitiale(feuille.id, reglages, false) };
}

/** Ouvre, ou remet au premier plan, un document qui garde sa place, sa page et son zoom. */
export function ouvrirDocument(documents: DocumentOuvert[], cle: string, place: { x: number; y: number }): DocumentOuvert[] {
  const connu = documents.find((d) => d.cle === cle);
  const ouvert = connu ? { ...connu, ouverte: true, reduite: false } : { cle, ouverte: true, ...place, largeur: 460, hauteur: 520, page: 1, zoom: 1 };
  return [...documents.filter((d) => d.cle !== cle), ouvert];
}

/** Bureau de départ : des feuilles en nombre suffisant, sans rien préparer du raisonnement. */
export function bureauInitial(exercice: Exercice, tentativeId: string, reglages: ReglagesBureau = REGLAGES_DEFAUT): TravailBureau {
  const { travaux, comptes, questions } = exercice.resolution;
  const nombre =
    (questions.length > 0 ? 1 : 0) +
    (travaux.includes('journal') ? 1 : 0) +
    (travaux.includes('comptes') ? Math.max(1, Math.ceil(comptes.length / 9)) : 0) +
    (travaux.includes('bilan') ? 1 : 0);
  const feuilles = repeter(Math.max(1, nombre), () => nouvelleFeuille(reglages.papier));
  const premiere = feuilles[0]!.id;
  return {
    id: tentativeId,
    contenu: { feuilles, elements: questions.length > 0 ? [creerElement('reponses', premiere)] : [] },
    vue: vueInitiale(premiere, reglages, true),
  };
}

/** Sur téléphone, les fenêtres prennent la même place : en ouvrir une referme les autres, sans rien perdre. */
export function uneSeuleFenetre(avant: VueBureau, apres: VueBureau): VueBureau {
  const ouvertes = (v: VueBureau) => ({
    enonce: v.enonce.etat !== 'ferme',
    aide: v.aide.ouverte,
    plan: v.plan.ouverte,
    calculatrice: !!v.calculatrice?.ouverte,
    documents: (v.documents ?? []).filter((d) => d.ouverte).map((d) => d.cle).join(),
  });
  const [a, b] = [ouvertes(avant), ouvertes(apres)];
  const nouvelle = (Object.keys(b) as (keyof typeof b)[]).find((k) => b[k] && b[k] !== a[k]);
  if (!nouvelle) return apres;
  const documents = apres.documents ?? [];
  const dernier = documents.findLast((d) => d.ouverte)?.cle;
  return {
    ...apres,
    enonce: nouvelle === 'enonce' ? apres.enonce : { ...apres.enonce, etat: 'ferme' },
    aide: { ...apres.aide, ouverte: nouvelle === 'aide' },
    plan: { ...apres.plan, ouverte: nouvelle === 'plan' },
    ...(apres.calculatrice ? { calculatrice: { ...apres.calculatrice, ouverte: nouvelle === 'calculatrice' } } : {}),
    documents: documents.map((d) => (d.ouverte && (nouvelle !== 'documents' || d.cle !== dernier) ? { ...d, ouverte: false } : d)),
  };
}
