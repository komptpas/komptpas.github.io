/**
 * Second avis sur les exercices de TVA, de personnel, de fin d'exercice et de B2 : chaque montant et chaque écriture
 * sont recalculés à partir du seul texte montré à l'étudiant, sans utiliser le code qui a créé l'exercice.
 */
import { describe, expect, it } from 'vitest';
import type { Bloc } from '../src/contenu/types';
import publie from '../src/contenus/komptpas-b1.json';
import { validerPaquet } from '../src/contenu/validation';
import { combinaisonPossible, combinerExercices, genererExercice, verifierExercice } from '../src/metier/exercices/generation';
import { MODELES } from '../src/metier/exercices/modeles';
import { MODELES_SUITE } from '../src/metier/exercices/modelesSuite';
import type { Difficulte, OperationComptable, Resolution } from '../src/metier/exercices/types';

const TIRAGES = 400;
/** Examens faits d'un seul modèle. */
const SEULS: Record<string, string> = { 'examen-synthese-3': 'mois-tva-salaires', 'examen-b2-cession': 'b2-cession', 'examen-b2-creances': 'b2-creances-douteuses', 'examen-b2-affectation': 'b2-affecter-resultat', 'examen-b2-inventaire': 'b2-inventaire' };
const cent = (t: string) => Math.round(Number(t.replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')) * 100);
const MONTANT = /(\d[\d\s\u202f\u00a0]*,\d\d)(?=\s*€)/g;
const montants = (t: string) => [...t.matchAll(MONTANT)].map((m) => cent(m[1]!));
const nombre = (t: string, motif: RegExp) => {
  const m = motif.exec(t);
  if (!m) throw new Error(`${motif} absent de : ${t}`);
  return Number(m[1]!.replace(',', '.'));
};
const arrondi = Math.round;
const enTexte = (blocs: Bloc[]) => blocs.map((b) => ('texte' in b ? b.texte : 'elements' in b ? b.elements.join('\n') : 'lignes' in b ? b.lignes.map((l) => l.join(' | ')).join('\n') : '')).join('\n');

type Compta = Record<string, number>;
/** Écriture attendue : débit positif, crédit négatif, sur le premier numéro de chaque compte. */
const reelle = (r: Resolution, o: OperationComptable): Compta => {
  const e: Compta = {};
  for (const l of o.lignes) {
    const n = r.comptes.find((c) => c.cle === l.cle)!.numeros[0]!;
    e[n] = (e[n] ?? 0) + (l.sens === 'D' ? l.montant : -l.montant);
  }
  return e;
};
const BIENS: [RegExp, string, string][] = [[/machine/, '23', '2309'], [/mobilier/, '24', '2409'], [/camionnette/, '24', '2419']];
const bienDe = (t: string) => BIENS.find(([m]) => m.test(t))!;

/** Ce qu'un comptable écrirait en lisant l'énoncé ; `avant` contient les phrases précédentes. */
function ecritureDe(o: OperationComptable, tout: string, avant: Compta[]): Compta {
  const t = o.enonce;
  const m = montants(t);
  if (/^Facture reçue/.test(t)) {
    const tva = arrondi((m[0]! * nombre(t, /TVA (\d+) %/)) / 100);
    const compte = /revendre/.test(t) ? '604' : /publicité/.test(t) ? '61' : '24';
    return { [compte]: m[0]!, 411: tva, 440: -m[0]! - tva };
  }
  if (/^Facture envoyée/.test(t)) {
    const tva = arrondi((m[0]! * nombre(t, /TVA (\d+) %/)) / 100);
    return { 400: m[0]! + tva, 70: -m[0]!, 451: -tva };
  }
  if (/encaissée en espèces/.test(t)) {
    const base = arrondi(m[0]! / (1 + nombre(t, /TVA de (\d+) %/) / 100));
    return { 57: m[0]!, 70: -base, 451: base - m[0]! };
  }
  if (/^Virement à un fournisseur/.test(t)) return { 440: m[0]!, 55: -m[0]! };
  if (/^Virement reçu d'un client/.test(t)) return { 55: m[0]!, 400: -m[0]! };
  if (/^Salaires du mois/.test(t)) return { 620: m[0]!, 454: -m[1]!, 453: -m[2]!, 455: m[1]! + m[2]! - m[0]! };
  if (/^Cotisation patronale/.test(t)) return { 621: m[0]!, 454: -m[0]! };
  // Paiements : ce qui a été crédité auparavant.
  const du = (n: string) => -avant.reduce((s, e) => s + (e[n] ?? 0), 0);
  if (/salaires nets/.test(t)) return { 455: du('455'), 55: -du('455') };
  if (/^Virement à l'ONSS/.test(t)) return { 454: du('454'), 55: -du('454') };
  if (/^Virement à l'État/.test(t)) return { 453: du('453'), 55: -du('453') };
  if (/^Amortissement de l'année/.test(t)) {
    const source = m.length ? t : tout;
    const an = montants(source)[0]! / nombre(source, /en (\d+) ans/);
    return { 6302: an, [bienDe(source)[2]]: -an };
  }
  if (/^Stock de/.test(t)) {
    const ecart = m[1]! - m[0]!;
    const [stock, variation] = /marchandises/.test(t) ? ['34', '6094'] : /premières/.test(t) ? ['300', '6090'] : ['330', '713'];
    return { [stock!]: ecart, [variation!]: -ecart };
  }
  if (/^Vente de ce bien/.test(t)) {
    const prix = montants(tout)[0]!;
    const an = prix / nombre(tout, /en (\d+) ans/);
    const deja = /aucun amortissement/.test(tout) ? 0 : /(une|\d+) années? complètes?/.exec(tout)![1] === 'une' ? 1 : nombre(tout, /(\d+) années? complètes?/);
    const annees = deja + (/Amortissement de l'année pour ce bien/.test(tout) ? 1 : 0);
    const resultat = m[0]! - (prix - an * annees);
    const [, actif, amorti] = bienDe(tout);
    return { 55: m[0]!, [amorti]: an * annees, [actif]: -prix, ...(resultat > 0 ? { 741: -resultat } : { 641: -resultat }) };
  }
  if (/Transfère sa créance/.test(t)) return { 407: m[0]!, 400: -m[0]! };
  if (/pense perdre/.test(t)) {
    const horsTva = arrondi(montants(/Le client Adam a de graves[^\n]*/.exec(tout)![0])[0]! / 1.21);
    const perte = arrondi((horsTva * nombre(t, /perdre (\d+) %/)) / 100);
    return { 634: perte, 409: -perte };
  }
  if (/faillite/.test(t)) {
    const horsTva = arrondi(m[0]! / 1.21);
    return { 642: horsTva, 411: m[0]! - horsTva, 407: -m[0]! };
  }
  if (/finalement tout payé/.test(t)) return { 409: m[0]!, 634: -m[0]! };
  if (/tribunal/.test(t)) return { 638: m[0]!, 164: -m[0]! };
  if (/toiture/.test(t)) {
    const part = m[0]! / nombre(t, /dans (\d+) ans/);
    return { 636: part, 162: -part };
  }
  if (/façade/.test(t)) return { 162: m[0]!, 636: -m[0]! };
  if (/^Emprunt bancaire/.test(t)) {
    const part = m[0]! / nombre(t, /en (\d+) tranches/);
    return { 17: part, 423: -part };
  }
  if (/01\/\d\d\/n/.test(t)) {
    const cetteAnnee = 13 - nombre(t, /01\/(\d\d)\/n/);
    const [ici, apres] = [(m[0]! * cetteAnnee) / 12, (m[0]! * (12 - cetteAnnee)) / 12];
    if (/assurance/.test(t)) return { 490: apres, 61: -apres };
    if (/placement/.test(t)) return { 491: ici, 751: -ici };
    if (/emprunt/.test(t)) return { 650: ici, 492: -ici };
    if (/Loyer/.test(t)) return { 746: apres, 493: -apres };
  }
  const a = affecter(tout);
  if (/^Couverture/.test(t)) return { 690: a.perte, 141: -a.perte };
  if (/^Dotation à la réserve/.test(t)) return { 6920: a.dotation, 130: -a.dotation };
  if (/dividende/.test(t)) return { 694: a.dividendes, 471: -a.dividendes };
  if (/^Report du solde/.test(t)) return { 693: a.report, 140: -a.report };
  throw new Error(`Opération inconnue : ${t}`);
}
function affecter(t: string) {
  const lire = (motif: RegExp) => (motif.test(t) ? cent(motif.exec(t)![1]!) : 0);
  const N = '(\\d[\\d\\s\\u202f\\u00a0]*,\\d\\d)';
  const benefice = lire(new RegExp(`bénéfice de ${N}`));
  const perte = lire(new RegExp(`perte reportée de ${N}`));
  const [capital, reserve, unitaire] = [lire(new RegExp(`capital est de ${N}`)), lire(new RegExp(`réserve légale de ${N}`)), lire(new RegExp(`brut de ${N}`))];
  const net = benefice - perte;
  const dotation = Math.max(0, Math.min(arrondi(net * 0.05), capital / 10 - reserve));
  const dividendes = unitaire * nombre(t, /ses (\d+) actions/);
  return { benefice, perte, capital, reserve, net, dotation, dividendes, report: net - dotation - dividendes };
}

/** Réponses courtes, recalculées à partir du texte. */
function reponses(id: string, t: string, r: Resolution): Record<string, number | string> {
  const m = montants(t);
  switch (id) {
    case 'tva-calculer': {
      const taux = nombre(t, /TVA (?:: |de )(\d+) %/) / 100;
      if (/Facture A/.test(t)) {
        const base = arrondi(m[1]! / 1.21);
        return { 'tva-a': arrondi(m[0]! * taux), 'total-a': m[0]! + arrondi(m[0]! * taux), 'base-b': base, 'tva-b': m[1]! - base };
      }
      const remise = arrondi((m[0]! * nombre(t, /remise de (\d+)/)) / 100);
      const net = m[0]! - remise + (/transport/.test(t) ? m[1]! : 0);
      const escompte = /escompte de/.test(t) ? arrondi((net * nombre(t, /escompte de (\d+)/)) / 100) : 0;
      const tva = arrondi((net - escompte) * taux);
      return { remise, net, tva, total: net + tva, ...(escompte ? { escompte, comptant: net - escompte + tva } : {}) };
    }
    case 'tva-periode': {
      const lignes = t.split('\n').filter((l) => l.includes(' | ')).map((l) => l.split(' | '));
      const somme = (ventes: boolean) => lignes.filter((l) => l[0]!.startsWith('Ventes') === ventes).reduce((s, l) => s + arrondi((cent(l[1]!) * parseInt(l[2]!)) / 100), 0);
      return soldeTva(somme(true), somme(false));
    }
    case 'mois-tva-salaires': {
      const e = r.operations.map((o) => reelle(r, o));
      return soldeTva(-e.reduce((s, x) => s + (x[451] ?? 0), 0), e.reduce((s, x) => s + (x[411] ?? 0), 0));
    }
    case 'salaire-calculer': {
      const ouvrier = /ouvrier/.test(t);
      const brut = ouvrier ? nombre(t, /travaillé (\d+) heures/) * m[0]! : m[0]!;
      const base = ouvrier ? arrondi(brut * 1.08) : brut;
      const onss = arrondi(base * 0.1307);
      const precompte = m[1]!;
      const patronal = arrondi(base * 0.25);
      return { brut, base, onss, imposable: brut - onss, net: brut - onss - precompte, patronal, cout: brut + patronal };
    }
    case 'amortissement-calculer': {
      const an = /en (\d+) ans/.test(t) ? m[0]! / nombre(t, /en (\d+) ans/) : (m[0]! * nombre(t, /de ([\d,]+) % par an/)) / 100;
      const n = nombre(t, /après (\d+) exercices/);
      const premiere = (an * (13 - nombre(t, /01\/(\d\d)\/n/))) / 12;
      const cumul = premiere + an * (n - 1);
      return { annuel: an, premiere, cumul, nette: m[0]! - cumul };
    }
    case 'b2-cession': {
      const vente = ecritureDe(r.operations.at(-1)!, t, []);
      const [, actif, amorti] = bienDe(t);
      const gain = vente[741] !== undefined;
      return { cumul: vente[amorti]!, nette: -vente[actif]! - vente[amorti]!, ecart: gain ? -vente[741]! : vente[641]!, sens: gain ? 'Plus-value' : 'Moins-value' };
    }
    case 'b2-creances-douteuses': {
      const horsTva = arrondi(montants(/Adam a de graves[^\n]*/.exec(t)![0])[0]! / 1.21);
      return { 'hors-tva': horsTva, reduction: arrondi((horsTva * nombre(t, /perdre (\d+) %/)) / 100) };
    }
    case 'b2-affecter-resultat': {
      const a = affecter(t);
      return { 'a-affecter': a.net, dotation: a.dotation, dividende: a.dividendes, report: a.report };
    }
    case 'b2-variation-stocks':
      return Object.fromEntries(r.operations.flatMap((o) => { const [a, b] = montants(o.enonce) as [number, number]; return [[`montant-${o.id}`, Math.abs(b - a)], [`sens-${o.id}`, b > a ? 'Hausse du stock' : 'Baisse du stock']]; }));
    case 'b2-reclasser-dettes':
      return Object.fromEntries(r.operations.map((o, i) => [`part-${i}`, montants(o.enonce)[0]! / nombre(o.enonce, /en (\d+) tranches/)]));
    case 'b2-regularisation-choisir': {
      const cas = t.split('\n').slice(1).map((ligne) => Object.entries(ecritureDe({ enonce: ligne } as OperationComptable, t, [])).find(([n]) => n.startsWith('49'))!);
      const NOMS: Record<string, string> = { 490: '490 Charges à reporter', 491: '491 Produits acquis', 492: '492 Charges à imputer', 493: '493 Produits à reporter' };
      return Object.fromEntries(r.questions.map((q, i) => [q.id, i % 2 === 0 ? NOMS[cas[i / 2]![0]]! : Math.abs(cas[(i - 1) / 2]![1])]));
    }
    default:
      return {};
  }
}
function soldeTva(due: number, deductible: number) {
  const aPayer = due > deductible;
  return { 'tva-due': due, 'tva-deductible': deductible, 'tva-solde': Math.abs(due - deductible), 'tva-sens': aPayer ? "À payer à l'État" : "À récupérer auprès de l'État", 'tva-grille': aPayer ? 'Grille 71' : 'Grille 72' };
}

function controler(id: string, enonce: Bloc[], r: Resolution, ou: string) {
  const tout = enTexte(enonce);
  expect(tout, ou).not.toMatch(/undefined|NaN|null|\[object|-\d/);
  // Rien de nul ni de négatif, et des montants plausibles.
  for (const m of montants(tout)) expect(m, ou).toBeGreaterThan(0);
  const avant: Compta[] = [];
  for (const o of r.operations) {
    expect(tout, ou).toContain(o.enonce);
    const attendue = ecritureDe(o, tout, avant);
    expect(reelle(r, o), `${ou} : ${o.enonce}`).toEqual(attendue);
    expect(Object.values(attendue).reduce((s, x) => s + x, 0), ou).toBe(0);
    for (const l of o.lignes) expect(l.montant > 0 && Number.isInteger(l.montant), ou).toBe(true);
    avant.push(attendue);
  }
  if (r.questions.length === 0) return;
  const calculees = reponses(id, tout, r);
  for (const q of r.questions) {
    expect(calculees[q.id], `${ou} : ${q.id}`).toBeDefined();
    expect(typeof q.attendu === 'number' ? q.attendu : q.attendu[0], `${ou} : ${q.intitule}\n${tout}`).toBe(calculees[q.id]);
    if (typeof q.attendu !== 'number') expect(q.attendu, ou).toHaveLength(1);
  }
}

describe('second calcul des nouveaux exercices', () => {
  const cas = MODELES_SUITE.flatMap((m) => m.difficultes.map((d) => [m.id, d, m] as const));
  it.each(cas)(`%s, niveau %i : ${TIRAGES} tirages recalculés depuis l'énoncé`, (id, difficulte, modele) => {
    for (let g = 1; g <= TIRAGES; g++) {
      const e = genererExercice(modele, difficulte as Difficulte, g * 7919 + 13);
      controler(id, e.enonce, e.resolution, `${id} niveau ${difficulte}, graine ${g * 7919 + 13}`);
    }
  });
});

describe('combinaisons', () => {
  it('réunit toutes les paires possibles sans mélanger les réponses', () => {
    let paires = 0;
    for (const a of MODELES)
      for (const b of MODELES) {
        if (a.id === b.id || !combinaisonPossible([a.id, b.id])) continue;
        paires++;
        for (const graine of [11, 1234, 98_765]) {
          const e = combinerExercices([a.id, b.id], 3, graine);
          expect(verifierExercice(e), `${a.id} + ${b.id}, ${graine}`).toEqual([]);
          for (const q of e.resolution.questions.filter((x) => x.formule)) {
            const total = q.formule!.reduce((s, f) => s + f.signe * (e.resolution.questions.find((x) => x.id === f.question)!.attendu as number), q.donnee ?? 0);
            expect(total, `${a.id} + ${b.id} : ${q.id}`).toBe(q.attendu);
          }
        }
      }
    expect(paires).toBeGreaterThan(40);
  });
  it('garde la tolérance d’arrondi', () => {
    expect(combinerExercices(['salaire-calculer', 'salaire-journal'], 3, 5).resolution.tolerance).toBe(2);
  });
});

describe('examens publiés', () => {
  const paquet = validerPaquet(publie);
  it('recalcule chaque examen depuis son énoncé', () => {
    const modeles = new Map(MODELES_SUITE.map((m) => [m.titre, m.id]));
    let controles = 0;
    for (const matiere of paquet.matieres)
      for (const examen of matiere.examens ?? []) {
        const { solution: r } = examen.resolution!;
        // Un examen combiné sépare ses parties par un titre ; les opérations appartiennent à la partie du journal.
        const parties: { id?: string; blocs: Bloc[] }[] = [];
        for (const bloc of examen.enonce) {
          const titre = 'texte' in bloc ? /^\*\*Partie \d+\. (.+)\*\*$/.exec(bloc.texte)?.[1] : undefined;
          if (titre) parties.push({ id: modeles.get(titre), blocs: [] });
          else (parties.at(-1) ?? (parties.push({ id: SEULS[examen.id], blocs: [] }), parties[0]!)).blocs.push(bloc);
        }
        if (parties.some((p) => !p.id)) continue;
        const restantes = [...r.questions];
        for (const { id, blocs } of parties) {
          const texteDe = enTexte(blocs);
          const operations = r.operations.filter((o) => texteDe.includes(o.enonce));
          const attendues = reponses(id!, texteDe, { ...r, operations, questions: restantes });
          const ici = restantes.filter((q) => q.id in attendues);
          restantes.splice(0, restantes.length, ...restantes.filter((q) => !ici.includes(q)));
          controler(id!, blocs, { ...r, operations, questions: ici }, examen.id);
        }
        expect(restantes, examen.id).toEqual([]);
        controles++;
      }
    expect(controles).toBe(10);
  });
  it('accepte une copie juste, y compris arrondie au centime près quand c’est prévu', () => {
    const salaires = paquet.matieres[0]!.examens!.find((e) => e.id === 'examen-salaires-1')!;
    expect(salaires.resolution!.solution.tolerance).toBe(2);
  });
  it('garde des consignes, des compétences et des durées cohérentes', () => {
    for (const matiere of paquet.matieres) {
      const connues = new Set(matiere.chapitres.flatMap((c) => c.notions.flatMap((n) => n.competences.map((k) => k.id))));
      for (const examen of matiere.examens ?? []) {
        const { solution: r, duree } = examen.resolution!;
        for (const x of [...r.questions, ...r.operations]) expect(connues, `${examen.id} ${x.competence}`).toContain(x.competence);
        expect(new Set(r.questions.map((q) => q.id)).size, examen.id).toBe(r.questions.length);
        expect(new Set(r.operations.map((o) => o.numero)).size, examen.id).toBe(r.operations.length);
        expect(duree, examen.id).toBeGreaterThan(15);
        for (const id of examen.chapitreIds) expect(matiere.chapitres.some((c) => c.id === id), `${examen.id} ${id}`).toBe(true);
      }
    }
  });
});
