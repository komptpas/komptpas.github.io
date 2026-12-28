import { describe, expect, it } from 'vitest';
import publie from '../src/contenus/komptpas-b1.json';
import type { Paquet } from '../src/contenu/types';
import { validerPaquet } from '../src/contenu/validation';
import { examenDuCours } from '../src/coordination/exercices';
import {
  ajouter,
  bureauInitial,
  bureauLibre,
  collerGroupe,
  creerElement,
  deplacerElements,
  fichesDepuisComptes,
  modeleDepuis,
  MODELES_JOURNAL,
  ouvrirDocument,
} from '../src/metier/bureau/contenu';
import { chemin, creerDessin, pointsDe, redresser, simplifier, touche } from '../src/metier/bureau/dessin';
import type { CompteT, ContenuBureau, Fiche, Journal } from '../src/metier/bureau/types';
import { calculerTva, ecrireNombre, evaluer } from '../src/metier/calculatrice';
import { corriger } from '../src/metier/correction/corriger';
import { travailDeReference } from '../src/metier/correction/reference';
import { combinerExercices, genererExercice, verifierExercice } from '../src/metier/exercices/generation';
import { modeleDe } from '../src/metier/exercices/modeles';

const SANS_HAUTEUR = new Map<string, number>();
const crayon = { epaisseur: 3, couleur: 'encre' } as const;
const vide = () => bureauLibre('b', { papier: 'lignee', mode: 'page' });

describe('calculatrice', () => {
  it.each([
    ['1 250,50 + 2 × 10', 1270.5],
    ['(2+3)*4', 20],
    ['200 + 10 %', 220],
    ['200 × 10%', 20],
    ['200 - 25%', 150],
    ['√81', 9],
    ['12²', 144],
    ['0,1+0,2', 0.3],
    ['-5+8', 3],
    ['100:8', 12.5],
  ])('calcule %s', (calcul, attendu) => expect(evaluer(calcul)).toBe(attendu));
  it.each(['', '5+', '5/0', '(2+3', 'abc', '1,2,3', '√-4', 'alert(1)'])('refuse « %s » sans inventer de résultat', (calcul) => expect(evaluer(calcul)).toBeNull());
  it('calcule la TVA dans les deux sens, au centime', () => {
    expect(calculerTva(1000, 21, 'ajouter')).toBe(1210);
    expect(calculerTva(1210, 21, 'retirer')).toBe(1000);
    expect(calculerTva(99.99, 6, 'seule')).toBe(6);
  });
  it('écrit les nombres comme en Belgique, et relit ce qu’elle écrit', () => {
    expect(ecrireNombre(1234567.5)).toBe('1 234 567,5');
    expect(ecrireNombre(-1200)).toBe('-1 200');
    expect(ecrireNombre(0.00001234)).toBe('0,00001234');
    expect(evaluer(ecrireNombre(1234567.5))).toBe(1234567.5);
  });
});

describe('dessins', () => {
  it('garde la forme du tracé avec moins de points', () => {
    const droite = Array.from({ length: 200 }, (_, i) => ({ x: i, y: 50 }));
    expect(simplifier(droite)).toHaveLength(2);
    const courbe = Array.from({ length: 200 }, (_, i) => ({ x: i, y: 50 + 30 * Math.sin(i / 20) }));
    const dessin = creerDessin('stylo', courbe, crayon, 'f')!;
    expect(dessin.points.length / 2).toBeLessThan(60);
    for (const p of courbe) expect(touche(dessin, p, 1)).toBe(true);
    expect(chemin(dessin)).toMatch(/^M[\d. ]+Q/);
  });
  it('se déplace et se redimensionne sans perdre ses proportions', () => {
    const dessin = creerDessin('fleche', [{ x: 10, y: 60 }, { x: 110, y: 20 }], crayon, 'f')!;
    const grand = { ...dessin, x: 0, y: 0, largeur: 200, hauteur: 80 };
    expect(pointsDe(grand)).toEqual([{ x: 0, y: 80 }, { x: 200, y: 0 }]);
  });
  it('efface une forme par son trait, pas par son intérieur vide', () => {
    const rectangle = creerDessin('rectangle', [{ x: 0, y: 0 }, { x: 100, y: 100 }], crayon, 'f')!;
    expect(touche(rectangle, { x: 0, y: 50 }, 5)).toBe(true);
    expect(touche(rectangle, { x: 50, y: 50 }, 5)).toBe(false);
    expect(creerDessin('trait', [{ x: 5, y: 5 }, { x: 6, y: 5 }], crayon, 'f')).toBeNull();
  });
  it('aligne discrètement un trait de clôture sur le compte voisin', () => {
    const cadre = { x: 100, y: 100, largeur: 200, hauteur: 150 };
    expect(redresser({ x: 104, y: 200 }, { x: 296, y: 206 }, [cadre])).toEqual([{ x: 100, y: 200 }, { x: 300, y: 200 }]);
    expect(redresser({ x: 0, y: 0 }, { x: 50, y: 50 }, [cadre])).toEqual([{ x: 0, y: 0 }, { x: 50, y: 50 }]);
  });
});

describe('feuilles et tableaux', () => {
  it('prépare une fiche par compte en T, sans recopier aucun montant', () => {
    const { contenu } = vide();
    const f = contenu.feuilles[0]!.id;
    const banque: CompteT = { ...(creerElement('compteT', f) as CompteT), numero: '550', intitule: 'Banque', solde: '900', sensSolde: 'SD' };
    banque.lignes[0] = { refD: '0', debit: '1000', refC: '1', credit: '100' };
    const depart: ContenuBureau = { ...contenu, elements: [banque, creerElement('compteT', f)] };
    const suite = fichesDepuisComptes(depart, SANS_HAUTEUR);
    const fiches = suite.elements.filter((e): e is Fiche => e.type === 'fiche');
    expect(fiches).toHaveLength(1);
    expect(fiches[0]).toMatchObject({ numero: '550', intitule: 'Banque', solde: '', sensSolde: '' });
    expect(fiches[0]!.lignes.every((l) => Object.keys(l).length === 0)).toBe(true);
    expect(suite.feuilles).toHaveLength(2);
    expect(fichesDepuisComptes(suite, SANS_HAUTEUR)).toBe(suite);
  });
  it('garde la structure d’un journal, jamais ses écritures', () => {
    const journal = creerElement('journal', 'f', MODELES_JOURNAL[2]) as Journal;
    journal.lignes[0] = { libelle: 'Secret', debit: '500', 'libre:justification': 'Facture' };
    const modele = modeleDepuis({ ...journal, hauteurLigne: 38 }, 'Le mien');
    // L'identifiant, tiré au sort, peut contenir « 500 » par hasard.
    expect(JSON.stringify({ ...modele, id: '' })).not.toMatch(/Secret|500|Facture/);
    const recree = creerElement('journal', 'f', modele) as Journal;
    expect(recree).toMatchObject({ hauteurLigne: 38, colonnes: journal.colonnes });
    expect(recree.lignes).toHaveLength(journal.lignes.length);
  });
  it('déplace un groupe sans le déformer, et sans sortir de la feuille', () => {
    const { contenu } = vide();
    const f = contenu.feuilles[0]!.id;
    const [a, b] = [{ ...creerElement('compteT', f), x: 40, y: 50 }, { ...creerElement('compteT', f), x: 300, y: 90 }];
    const suite = deplacerElements({ ...contenu, elements: [a, b] }, [a.id, b.id], -500, -500);
    expect(suite.elements.map((e) => [e.x, e.y])).toEqual([[0, 0], [260, 40]]);
    const copies = collerGroupe(suite, suite.elements, undefined, SANS_HAUTEUR).elements.slice(2);
    expect(copies[1]!.x - copies[0]!.x).toBe(260);
    expect(new Set([...copies, ...suite.elements].map((e) => e.id)).size).toBe(4);
  });
  it('laisse un dessin où il est tracé, et ne le compte pas comme obstacle', () => {
    const { contenu } = vide();
    const f = contenu.feuilles[0]!.id;
    const dessin = creerDessin('rectangle', [{ x: 0, y: 0 }, { x: 700, y: 900 }], crayon, f)!;
    const avec = ajouter(contenu, dessin, SANS_HAUTEUR);
    expect(avec.elements[0]).toEqual(dessin);
    expect(ajouter(avec, creerElement('compteT', f), SANS_HAUTEUR).elements[1]).toMatchObject({ feuilleId: f, x: 32, y: 32 });
  });
  it('rouvre un document à sa place, à sa page et avec son zoom', () => {
    const [ouvert] = ouvrirDocument([], 'annexe:a', { x: 5, y: 6 });
    const ferme = [{ ...ouvert!, x: 90, page: 2, zoom: 1.5, ouverte: false, reduite: true }];
    expect(ouvrirDocument(ferme, 'annexe:a', { x: 5, y: 6 })).toEqual([{ ...ferme[0], ouverte: true, reduite: false }]);
  });
  it('applique le papier et la présentation choisis', () => {
    expect(vide()).toMatchObject({ contenu: { feuilles: [{ papier: 'lignee' }], elements: [] }, vue: { mode: 'page', enonce: { etat: 'ferme' } } });
    const exercice = genererExercice(modeleDe('cycle-complet')!, 4, 5);
    const { contenu, vue } = bureauInitial(exercice, 't', { papier: 'quadrillee', mode: 'page' });
    expect(contenu.feuilles.every((x) => x.papier === 'quadrillee')).toBe(true);
    expect(vue.mode).toBe('page');
  });
});

/** Recopie les comptes en T du corrigé sur des fiches. */
function enFiches(contenu: ContenuBureau): Fiche[] {
  return contenu.elements
    .filter((e): e is CompteT => e.type === 'compteT')
    .map((c) => ({
      ...(creerElement('fiche', c.feuilleId) as Fiche),
      numero: c.numero,
      intitule: c.intitule,
      lignes: c.lignes.flatMap((l) => [
        ...(l.debit ? [{ libelle: `${l.refD}. Report`, debit: l.debit }] : []),
        ...(l.credit ? [{ libelle: `Report (${l.refC})`, credit: l.credit }] : []),
      ]),
      solde: c.solde,
      sensSolde: c.sensSolde,
    }));
}

describe('correction des fiches et de la clôture manuelle', () => {
  const exercice = genererExercice(modeleDe('comptes-enregistrer')!, 3, 77);
  const reference = travailDeReference(exercice);
  const autres = reference.elements.filter((e) => e.type !== 'compteT');
  it('accepte le grand livre sous forme de fiches', () => {
    const correction = corriger(exercice, { ...reference, elements: [...autres, ...enFiches(reference)] });
    expect(correction.erreurs).toEqual([]);
    expect(correction.points.length).toBeGreaterThan(5);
  });
  it('lit le solde final dans la colonne Solde', () => {
    const fiches = enFiches(reference).map((f) => ({ ...f, solde: '', sensSolde: '' as const, lignes: f.lignes.map((l, i) => (i === f.lignes.length - 1 ? { ...l, solde: `${f.solde} ${f.sensSolde}` } : l)) }));
    expect(corriger(exercice, { ...reference, elements: [...autres, ...fiches] }).erreurs).toEqual([]);
  });
  it('ne double pas un compte présent en T et en fiche', () => {
    const correction = corriger(exercice, { ...reference, elements: [...reference.elements, ...enFiches(reference)] });
    expect(correction.erreurs).toEqual([]);
    expect(correction.remarques.some((r) => r.includes('en T et en fiche'))).toBe(true);
    // Des fiches préparées mais encore vides ne cachent pas les comptes en T.
    const vides = enFiches(reference).map((f) => ({ ...f, lignes: [{}], solde: '', sensSolde: '' as const }));
    expect(corriger(exercice, { ...reference, elements: [...reference.elements, ...vides] }).erreurs).toEqual([]);
  });
  it('trouve encore une erreur dans une fiche', () => {
    const fiches = enFiches(reference);
    fiches[0]!.solde = '1';
    const { erreurs } = corriger(exercice, { ...reference, elements: [...autres, ...fiches] });
    expect(erreurs).toHaveLength(1);
    expect(erreurs[0]!.elementId).toBe(fiches[0]!.id);
  });
  it('comprend une clôture tracée à la main : solde du petit côté, trait, puis totaux', () => {
    const elements = reference.elements.map((e) => {
      if (e.type !== 'compteT') return e;
      const somme = (cle: 'debit' | 'credit') => e.lignes.reduce((t, l) => t + (evaluer(l[cle]) ?? 0), 0);
      const total = ecrireNombre(Math.max(somme('debit'), somme('credit')));
      const solde = e.sensSolde === 'SD' ? { refD: '', debit: '', refC: 'SD', credit: e.solde } : { refD: 'SC', debit: e.solde, refC: '', credit: '' };
      return {
        ...e,
        solde: '',
        sensSolde: '' as const,
        cloture: false,
        totalD: '',
        totalC: '',
        lignes: [...e.lignes.map((l) => ({ ...l, trait: undefined })), { ...solde, trait: 'simple' as const }, { refD: '', debit: total, refC: '', credit: total, trait: 'double' as const }],
      };
    });
    expect(corriger(exercice, { ...reference, elements }).erreurs).toEqual([]);
  });
});

describe('examens et longues synthèses', () => {
  const paquet = validerPaquet(structuredClone(publie)) as Paquet;
  const matiere = paquet.matieres[0]!;
  it('propose des examens variés, dont le corrigé est vérifié', () => {
    const examens = matiere.examens!;
    expect(new Set(examens.map((e) => e.type))).toEqual(new Set(['interrogation', 'synthese', 'blanc']));
    for (const examen of examens) {
      const exercice = examenDuCours(examen, matiere)!;
      expect(verifierExercice(exercice), examen.id).toEqual([]);
      expect(exercice.generation).toBeUndefined();
    }
  });
  it('contient dans ses documents tout ce que l’énoncé ne dit plus', () => {
    for (const graine of [1, 2, 3, 4, 5]) {
      const exercice = genererExercice(modeleDe('synthese-documents')!, 5, graine);
      const lisible = JSON.stringify([exercice.enonce, exercice.annexes]).replace(/[\s\u00a0\u202f]/g, '');
      const { operations, ouverture } = exercice.resolution;
      expect(operations.length).toBeGreaterThanOrEqual(12);
      for (const montant of [...ouverture.map((o) => o.montant), ...operations.map((o) => o.lignes[0]!.montant)]) {
        const ecrit = ecrireNombre(montant / 100).replace(/ /g, '');
        expect(lisible, `${graine} : ${ecrit}`).toContain(ecrit);
      }
    }
  });
  it('garde les annexes dans une combinaison', () => {
    expect(combinerExercices(['bilan-classer', 'synthese-documents'], 5, 9).annexes!.length).toBeGreaterThan(3);
  });
  it('refuse un examen sans solution, un chapitre inconnu ou une image étrangère', () => {
    const refuse = (modifier: (e: Record<string, unknown>) => void) => {
      const copie = structuredClone(publie) as unknown as Paquet;
      modifier(copie.matieres[0]!.examens!.at(-1)! as unknown as Record<string, unknown>);
      return expect(() => validerPaquet(copie));
    };
    refuse((e) => delete e.resolution).toThrow();
    refuse((e) => (e.chapitreIds = ['inconnu'])).toThrow();
    refuse((e) => (e.autorisations = {})).toThrow();
    const image = (donnees: string) => (e: Record<string, unknown>) => (e.enonce = [{ type: 'image', donnees, description: 'Facture' }]);
    refuse(image('https://exemple.be/a.png')).toThrow();
    refuse(image('data:image/svg+xml;base64,AAAA')).toThrow();
    refuse(image('data:image/png;base64,iVBORw0KGgo=')).not.toThrow();
  });
});
