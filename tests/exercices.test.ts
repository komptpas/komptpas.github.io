import { describe, expect, it } from 'vitest';
import { assembler } from '../src/contenu/catalogue';
import { validerPaquet } from '../src/contenu/validation';
import publie from '../src/contenus/komptpas-b1.json';
import type { Bilan, CompteT, ContenuBureau, Journal } from '../src/metier/bureau/types';
import { corriger, noter } from '../src/metier/correction/corriger';
import { travailDeReference } from '../src/metier/correction/reference';
import { anomalies, creerAlea, genererExercice, verifierExercice } from '../src/metier/exercices/generation';
import { MODELES, modeleDe } from '../src/metier/exercices/modeles';
import { POSTES } from '../src/metier/exercices/postes';
import type { Difficulte, Exercice } from '../src/metier/exercices/types';
import { bureauInitial } from '../src/metier/bureau/contenu';
import { ecrireMontant, lireMontant } from '../src/metier/montants';
import { compteDeRattachement, type PlanComptable } from '../src/metier/planComptable';
import pcmn from '../src/contenus/pcmn.json';

const generer = (id: string, difficulte: Difficulte, graine = 42) => genererExercice(modeleDe(id)!, difficulte, graine);
const element = <T>(contenu: ContenuBureau, type: string) => contenu.elements.filter((e) => e.type === type) as T[];
const cles = (exercice: Exercice, contenu: ContenuBureau) => corriger(exercice, contenu).erreurs.map((e) => [e.cle, e.nature]);

describe('montants', () => {
  it('lit les écritures courantes et refuse le reste', () => {
    for (const saisie of ['1 500', '1500,00', '1.500,00 €', '1500.00', '1.500']) expect(lireMontant(saisie)).toBe(150_000);
    expect(lireMontant('')).toBeNull();
    for (const saisie of ['douze', '1,234', '12,5,0']) expect(lireMontant(saisie)).toBeNaN();
    expect(ecrireMontant(123_456_789)).toBe('1 234 567,89');
  });
});

describe('modèles', () => {
  const cas = MODELES.flatMap((m) => m.difficultes.map((d) => [m.id, d] as const));
  it.each(cas)('%s, niveau %i : 150 tirages corrects et variés', (id, difficulte) => {
    const modele = modeleDe(id)!;
    const vus = new Set<string>();
    for (let graine = 1; graine <= 150; graine++) {
      const exercice = genererExercice(modele, difficulte, graine * 977);
      expect(verifierExercice(exercice)).toEqual([]);
      expect(exercice.competences.length).toBeGreaterThan(0);
      vus.add(JSON.stringify([exercice.enonce, exercice.resolution.questions]));
    }
    expect(vus.size).toBeGreaterThan(100);
  });
  it('redonne le même exercice avec la même graine', () => {
    expect(generer('cycle-complet', 5, 9)).toEqual(generer('cycle-complet', 5, 9));
    expect(creerAlea(3).entier(0, 1e6)).toBe(creerAlea(3).entier(0, 1e6));
  });
  it('augmente réellement la difficulté', () => {
    const taille = (d: Difficulte) => generer('journal-passer', d).resolution.operations.length;
    expect(taille(1)).toBeLessThan(taille(4));
  });
  it('relie chaque modèle à un chapitre et à des explications du site', () => {
    const catalogue = assembler([validerPaquet(publie)]);
    const chapitres = catalogue.matieres.flatMap((m) => m.chapitres.map((c) => ({ ...c, matiereId: m.id })));
    for (const modele of MODELES) {
      const propres = chapitres.filter((c) => c.matiereId === modele.matiereId);
      const connues = propres.flatMap((c) => c.notions.flatMap((n) => n.competences.map((k) => k.id)));
      for (const id of modele.chapitreIds) expect(propres.some((c) => c.id === id), `${modele.id} ${id}`).toBe(true);
      for (const difficulte of modele.difficultes) {
        const exercice = genererExercice(modele, difficulte, 31);
        for (const c of exercice.competences) expect(connues, `${modele.id} ${c}`).toContain(c);
        for (const c of [...exercice.resolution.questions, ...exercice.resolution.operations]) expect(exercice.competences, modele.id).toContain(c.competence);
      }
    }
  });
  it('retrouve chaque réponse calculée à partir de sa formule', () => {
    for (const modele of MODELES)
      for (const difficulte of modele.difficultes)
        for (let graine = 1; graine <= 20; graine++) {
          const { questions } = genererExercice(modele, difficulte, graine * 131).resolution;
          for (const q of questions.filter((x) => x.formule)) {
            const calcule = q.formule!.reduce((t, f) => t + f.signe * (questions.find((x) => x.id === f.question)!.attendu as number), q.donnee ?? 0);
            expect(calcule, `${modele.id} ${q.id}`).toBe(q.attendu);
          }
        }
  });
  it('ne compte qu’une erreur quand un calcul faux se reporte sur la suite', () => {
    const exercice = generer('salaire-calculer', 2);
    const travail = travailDeReference(exercice);
    const reponses = element<{ type: 'reponses'; valeurs: Record<string, string> }>(travail, 'reponses')[0]!;
    for (const id of ['onss', 'imposable', 'net']) {
      const juste = exercice.resolution.questions.find((q) => q.id === id)!.attendu as number;
      reponses.valeurs[id] = ecrireMontant(juste + (id === 'onss' ? 10_000 : -10_000));
    }
    expect(cles(exercice, travail)).toEqual([['reponse:onss', 'calcul']]);
  });
  it('refait les calculs de TVA, de salaire et de régularisation sans passer par le modèle', () => {
    for (let graine = 1; graine <= 40; graine++) {
      for (const o of generer('tva-journal', 3, graine).resolution.operations.filter((x) => x.lignes.length === 3)) {
        const taux = Number(/TVA (?:de )?(\d+) %/.exec(o.enonce)![1]);
        const montant = (cles_: string[]) => o.lignes.find((l) => cles_.includes(l.cle))!.montant;
        expect(montant(['tvaRecuperer', 'tvaPayer'])).toBe((montant(['achats', 'services', 'mobilier', 'prestations']) * taux) / 100);
      }
      for (const o of generer('b2-regularisation-journal', 3, graine).resolution.operations) {
        const total = lireMontant(/([\d\s.]+,\d\d)/.exec(o.enonce)![1]!)!;
        const debut = Number(/01\/(\d\d)\/n/.exec(o.enonce)![1]);
        const cetteAnnee = 13 - debut;
        const aReporter = ['assurance', 'loyer-recu'].includes(o.id);
        expect(o.lignes[0]!.montant, o.enonce).toBe((total * (aReporter ? 12 - cetteAnnee : cetteAnnee)) / 12);
      }
    }
  });
  it('utilise des numéros du PCMN', () => {
    const { comptes } = pcmn as PlanComptable;
    for (const poste of Object.values(POSTES)) for (const n of poste.numeros) expect(compteDeRattachement(comptes, `${n}0`)?.numero, n).toContain(n.length === 2 && n !== '55' && n !== '57' ? n : '');
  });
  it('ne prend pas les comptes environnementaux du PCMN pour un litige', () => {
    expect([...POSTES.provisionLitige.numeros, ...POSTES.dotationLitige.numeros]).not.toEqual(expect.arrayContaining(['163']));
    expect(POSTES.dotationLitige.numeros).not.toContain('637');
  });
  it('détecte une résolution incohérente', () => {
    const { resolution } = generer('cycle-complet', 5);
    const fausse = structuredClone(resolution);
    fausse.operations[0]!.lignes[0]!.montant += 100;
    expect(anomalies(fausse)).not.toEqual([]);
  });
});

describe('correction', () => {
  it('rattache toute la cascade à une seule erreur de compte', () => {
    const exercice = generer('cycle-complet', 5, 11);
    const travail = travailDeReference(exercice);
    const operation = exercice.resolution.operations.find((o) => o.id === 'loyer')!;
    expect(operation).toBeDefined();
    const montant = ecrireMontant(operation.lignes[0]!.montant);
    // Le loyer est inscrit au compte mobilier au lieu d'une charge, puis tout est reporté fidèlement.
    const ligne = element<Journal>(travail, 'journal')[0]!.lignes.find((l) => l.debit === montant)!;
    ligne.compte = '24';
    ligne.libelle = 'Mobilier';
    const [services, mobilier] = ['61', '24'].map((n) => element<CompteT>(travail, 'compteT').find((c) => c.numero === n)!) as [CompteT, CompteT];
    services.lignes = services.lignes.filter((l) => l.debit !== montant);
    mobilier.lignes.push({ refD: `(${operation.numero})`, debit: montant, refC: '', credit: '' });
    const ajuster = (compte: CompteT, ecart: number) => (compte.solde = ecrireMontant(lireMontant(compte.solde)! + ecart));
    ajuster(services, -operation.lignes[0]!.montant);
    ajuster(mobilier, operation.lignes[0]!.montant);
    const bilan = element<Bilan>(travail, 'bilan')[0]!;
    const plus = (l: { montant: string }) => (l.montant = ecrireMontant(lireMontant(l.montant)! + operation.lignes[0]!.montant));
    plus(bilan.actif.find((l) => l.intitule === 'Mobilier et matériel roulant')!);
    plus(bilan.actif.at(-1)!);
    plus(bilan.passif.find((l) => l.intitule.startsWith('Résultat'))!);
    plus(bilan.passif.at(-1)!);
    const correction = corriger(exercice, travail);
    expect(correction.erreurs.map((e) => [e.cle, e.nature])).toEqual([['journal:loyer', 'compte']]);
    expect(correction.erreurs[0]!.consequences.length).toBeGreaterThanOrEqual(4);
    const note = noter(correction);
    expect(note.total - note.obtenus).toBe(1);
  });

  it('reconnaît un sens inversé, un montant faux et un oubli comme trois erreurs indépendantes', () => {
    const exercice = generer('journal-passer', 3);
    const travail = travailDeReference(exercice);
    const [a, b, c] = exercice.resolution.operations;
    const journal = element<Journal>(travail, 'journal')[0]!;
    const de = (n: number) => journal.lignes.filter((l) => l.debit === ecrireMontant(n) || l.credit === ecrireMontant(n));
    for (const l of de(a!.lignes[0]!.montant)) [l.debit, l.credit] = [l.credit, l.debit];
    for (const l of de(b!.lignes[0]!.montant)) l[l.debit ? 'debit' : 'credit'] = '1,00';
    journal.lignes = journal.lignes.filter((l) => !de(c!.lignes[0]!.montant).includes(l));
    const erreurs = corriger(exercice, travail).erreurs;
    expect(erreurs.map((e) => [e.cle, e.nature]).slice(0, 1)).toEqual([[`journal:${a!.id}`, 'sens']]);
    // Une opération jamais inscrite n'est pas une erreur : elle reste à faire.
    expect(erreurs.some((e) => e.cle === `journal:${c!.id}`)).toBe(false);
    expect(corriger(exercice, travail).nonFaits!.map((e) => e.cle)).toEqual([`journal:${c!.id}`]);
  });

  it('accepte des écritures équivalentes : autre ordre, sous-comptes, libellés et formats différents', () => {
    const exercice = generer('journal-passer', 2);
    const travail = travailDeReference(exercice);
    const journal = element<Journal>(travail, 'journal')[0]!;
    for (const l of journal.lignes) if (l.compte) Object.assign(l, { compte: `${l.compte}0`, libelle: '', debit: l.debit?.replace(/ /g, ''), date: '' });
    // Écritures sans ligne vide, crédit avant débit.
    journal.lignes = journal.lignes.filter((l) => l.compte).reverse();
    expect(cles(exercice, travail)).toEqual([]);
  });

  it('distingue une erreur de calcul du solde et un mauvais sens de solde', () => {
    const exercice = generer('comptes-enregistrer', 2);
    const travail = travailDeReference(exercice);
    const banque = element<CompteT>(travail, 'compteT').find((c) => c.intitule === 'Banque')!;
    const capital = element<CompteT>(travail, 'compteT').find((c) => c.intitule === 'Capital')!;
    banque.solde = '12,00';
    capital.sensSolde = 'SD';
    expect(cles(exercice, travail)).toEqual(expect.arrayContaining([['solde:banque', 'calcul'], ['solde:capital', 'sens']]));
    expect(cles(exercice, travail)).toHaveLength(2);
  });

  it('corrige un bilan : classement, intrus, regroupement et capital cohérent', () => {
    const exercice = generer('bilan-construire', 3);
    const montantDe = (cle: string) => exercice.resolution.ouverture.find((o) => o.cle === cle)!.montant;
    const juste = travailDeReference(exercice);
    const actif = element<Bilan>(juste, 'bilan')[0]!;
    // Terrain et bâtiment réunis sur une ligne : présentation différente, pas une erreur.
    const lignes = actif.actif.filter((l) => !['Terrains', 'Constructions'].includes(l.intitule));
    lignes.splice(1, 0, { genre: 'poste', intitule: 'Terrains et constructions', montant: ecrireMontant(montantDe('terrain') + montantDe('immeuble')) });
    actif.actif = lignes;
    expect(cles(exercice, juste)).toEqual([]);

    const faux = travailDeReference(exercice);
    const bilan = element<Bilan>(faux, 'bilan')[0]!;
    const maison = exercice.resolution.intrus[0]!;
    bilan.actif.splice(1, 0, { genre: 'poste', intitule: 'Maison', montant: ecrireMontant(maison.montant) });
    for (const l of [bilan.actif.at(-1)!, bilan.passif.at(-1)!, bilan.passif.find((x) => x.intitule === 'Capital')!]) l.montant = ecrireMontant(lireMontant(l.montant)! + maison.montant);
    const stock = bilan.actif.find((l) => l.intitule === 'Marchandises')!;
    bilan.actif.splice(bilan.actif.indexOf(stock), 1);
    bilan.actif.splice(1, 0, stock);
    const correction = corriger(exercice, faux);
    expect(correction.erreurs.map((e) => [e.cle, e.nature])).toEqual([['bilan:intrus:maison', 'interpretation'], ['bilan:stock', 'classement']]);
    expect(correction.points.find((p) => p.cle === 'bilan:capital')?.etat).toBe('consequence');
  });

  it('reporte une erreur de total dans le capital sans la compter deux fois', () => {
    const exercice = generer('bilan-capital', 2);
    const travail = travailDeReference(exercice);
    const reponses = travail.elements[0] as { valeurs: Record<string, string> } & (typeof travail.elements)[0];
    for (const cle of ['total-actif', 'capital']) reponses.valeurs[cle] = ecrireMontant(lireMontant(reponses.valeurs[cle]!)! + 10_000);
    const correction = corriger(exercice, travail);
    expect(correction.erreurs.map((e) => e.cle)).toEqual(['reponse:total-actif']);
    expect(noter(correction)).toMatchObject({ obtenus: 2, total: 3 });
  });

  it('n’invente aucune erreur dans un travail vide, pour tous les modèles', () => {
    for (const modele of MODELES) {
      const exercice = genererExercice(modele, modele.difficultes.at(-1)!, 6);
      for (const contenu of [bureauInitial(exercice, 'x').contenu, { feuilles: travailDeReference(exercice).feuilles, elements: [] }]) {
        const correction = corriger(exercice, contenu);
        expect(correction.erreurs, modele.id).toEqual([]);
        expect(correction.nonFaits!.length, modele.id).toBeGreaterThan(0);
        expect(noter(correction).obtenus, modele.id).toBe(0);
      }
    }
  });

  it('compte dans un travail partiel les seules réponses fausses', () => {
    const exercice = generer('bilan-capital', 2);
    const travail = travailDeReference(exercice);
    const { valeurs } = travail.elements[0] as unknown as { valeurs: Record<string, string> };
    const [a, b, c] = Object.keys(valeurs) as [string, string, string];
    valeurs[a] = '1,00';
    valeurs[b] = '   ';
    valeurs[c] = '';
    const correction = corriger(exercice, travail);
    expect(correction.erreurs.map((e) => e.cle)).toEqual([`reponse:${a}`]);
    expect(correction.nonFaits!.map((e) => e.cle)).toEqual([`reponse:${b}`, `reponse:${c}`]);
  });

  it('garde comme erreur une écriture à moitié faite et un poste oublié dans un bilan terminé', () => {
    const passer = generer('journal-passer', 3);
    const demi = travailDeReference(passer);
    const journal = element<Journal>(demi, 'journal')[0]!;
    journal.lignes.splice(journal.lignes.findIndex((l) => l.credit), 1);
    expect(corriger(passer, demi).erreurs).toHaveLength(1);
    const construire = generer('bilan-construire', 3);
    const travail = travailDeReference(construire);
    const bilan = element<Bilan>(travail, 'bilan')[0]!;
    bilan.actif = bilan.actif.filter((l) => l.intitule !== 'Marchandises');
    expect(corriger(construire, travail).erreurs.map((e) => e.cle)).toContain('bilan:stock');
    for (const l of [...bilan.actif, ...bilan.passif]) if (l.genre === 'total') l.montant = '';
    const enCours = corriger(construire, travail);
    expect(enCours.erreurs.map((e) => e.cle)).not.toContain('bilan:stock');
    expect(enCours.nonFaits!.map((e) => e.cle)).toContain('bilan:stock');
  });

  it('accepte un arrondi d’un centime seulement quand l’exercice le permet', () => {
    const exercice = generer('journal-passer', 3);
    const travail = travailDeReference(exercice);
    const montant = exercice.resolution.operations[0]!.lignes[0]!.montant;
    for (const l of element<Journal>(travail, 'journal')[0]!.lignes) for (const cote of ['debit', 'credit'] as const) if (l[cote] === ecrireMontant(montant)) l[cote] = ecrireMontant(montant + 1);
    expect(corriger(exercice, travail).erreurs.length).toBeGreaterThan(0);
    expect(corriger({ ...exercice, resolution: { ...exercice.resolution, tolerance: 2 } }, travail).erreurs).toEqual([]);
  });

  it('ignore les brouillons et ne donne aucun point à une feuille vide', () => {
    const exercice = generer('cycle-complet', 4);
    const vide = { feuilles: travailDeReference(exercice).feuilles, elements: [] };
    expect(noter(corriger(exercice, vide)).obtenus).toBe(0);
    const brouillon = travailDeReference(exercice);
    for (const e of brouillon.elements) e.brouillon = true;
    expect(noter(corriger(exercice, brouillon)).obtenus).toBe(0);
  });
});
