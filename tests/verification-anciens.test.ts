/**
 * Second avis sur les neuf premiers types d'exercices (bilan, comptes en T, journal, synthèses) : la réponse est
 * reconstruite à partir de ce que l'étudiant voit, documents compris, sans utiliser le code qui a créé l'exercice.
 */
import { describe, expect, it } from 'vitest';
import type { Annexe, Bloc } from '../src/contenu/types';
import publie from '../src/contenus/komptpas-b1.json';
import { validerPaquet } from '../src/contenu/validation';
import { postesBilan, soldes } from '../src/metier/exercices/comptabilite';
import { genererExercice } from '../src/metier/exercices/generation';
import { modeleDe } from '../src/metier/exercices/modeles';
import type { Difficulte, OperationComptable, Resolution } from '../src/metier/exercices/types';

const TIRAGES = 400;
const ANCIENS = ['bilan-classer', 'bilan-capital', 'bilan-construire', 'comptes-enregistrer', 'comptes-solde', 'journal-passer', 'journal-grand-livre', 'cycle-complet', 'synthese-documents'];
const cent = (t: string) => Math.round(Number(t.replace(/[^\d,]/g, '').replace(',', '.')) * 100);
const montants = (t: string) => [...t.matchAll(/(\d[\d\s\u202f\u00a0]*,\d\d)(?=\s*€)/g)].map((m) => cent(m[1]!));
const enTexte = (blocs: Bloc[]) => blocs.map((b) => ('texte' in b ? b.texte : 'elements' in b ? b.elements.join('\n') : '')).join('\n');

type Rubrique = 'Actifs immobilisés' | 'Actifs circulants' | 'Capitaux propres' | "Dettes à plus d'un an" | 'Dettes à un an au plus' | "Hors du bilan de l'entreprise";
const [IMMO, CIRC, PROPRES, LONG, COURT, HORS]: Rubrique[] = ['Actifs immobilisés', 'Actifs circulants', 'Capitaux propres', "Dettes à plus d'un an", 'Dettes à un an au plus', "Hors du bilan de l'entreprise"];

/** Classement fait à la main, en lisant chaque phrase. L'ordre compte : le cas particulier avant le cas général. */
const CLASSEMENT: [RegExp, Rubrique][] = [
  [/maison privée/, HORS!],
  [/concessionnaire|marchandises|client Lambert|compte à vue|billets|six mois|voisin/, CIRC!],
  [/atelier|machine de production|bureaux et les armoires|licence|camionnette|filiale/, IMMO!],
  [/apporté par les propriétaires|bénéfices des années précédentes/, PROPRES!],
  [/huit ans/, LONG!],
  [/30 jours|TVA à payer|salaires du mois|dix mois/, COURT!],
];
/** Éléments décrits en phrases : numéro du PCMN et rubrique, établis à la main. */
const PATRIMOINE: [RegExp, string, Rubrique][] = [
  [/^terrain|un terrain/i, '220', IMMO!],
  [/bâtiment/i, '221', IMMO!],
  [/machines/i, '23', IMMO!],
  [/mobilier/i, '24', IMMO!],
  [/licence/i, '21', IMMO!],
  [/stock de marchandises/i, '34', CIRC!],
  [/clients doivent/i, '400', CIRC!],
  [/prêt accordé/i, '41', CIRC!],
  [/compte à terme/i, '53', CIRC!],
  [/compte à vue/i, '55', CIRC!],
  [/argent en caisse/i, '57', CIRC!],
  [/crédit bancaire à rembourser dans dix mois/i, '43', COURT!],
  [/emprunt bancaire à rembourser dans huit ans/i, '17', LONG!],
  [/factures de fournisseurs/i, '440', COURT!],
  [/impôts/i, '452', COURT!],
  [/ONSS/, '454', COURT!],
  [/salaires/i, '455', COURT!],
];
/** Noms des comptes dans un bilan ou une balance de départ. */
const NOMS: Record<string, [string, Rubrique]> = {
  Constructions: ['221', IMMO!],
  'Installations, machines et outillage': ['23', IMMO!],
  'Mobilier et matériel roulant': ['24', IMMO!],
  Clients: ['400', CIRC!],
  Banque: ['55', CIRC!],
  Caisse: ['57', CIRC!],
  Capital: ['10', PROPRES!],
  'Établissements de crédit, dette à plus d’un an': ['17', LONG!],
  Fournisseurs: ['440', COURT!],
};
const RUBRIQUE_DE = new Map(Object.values(NOMS));
const estActif = (r: Rubrique) => r === IMMO || r === CIRC;

/** Ce qu'un comptable écrirait : [débit, crédit]. Couvre les phrases, les factures et l'extrait de compte. */
const ECRITURES: [RegExp, string, string][] = [
  [/^Retrait .*(caisse)/, '57', '55'],
  [/^Versement de .* de la caisse|^Versement d'espèces venant de la caisse/, '55', '57'],
  [/^Achat à crédit de mobilier|^Bureaux et chaises/, '24', '440'],
  [/^Achat d'une machine payée|achat d'une machine-outil/, '23', '55'],
  [/^Paiement par virement d'une facture due à un fournisseur|^Virement à un fournisseur/, '440', '55'],
  [/^Le client .* paie par virement|^Virement reçu d'un client/, '55', '400'],
  [/^Le client .* paie en espèces/, '57', '400'],
  [/^Remboursement .*emprunt/, '17', '55'],
  [/nouvel emprunt/, '55', '17'],
  [/^Les propriétaires apportent|^Virement des propriétaires/, '55', '10'],
  [/facture de loyer|^Loyer de janvier/, '61', '440'],
  [/[Pp]ublicité/, '61', '55'],
  [/intérêts de l'emprunt/, '650', '55'],
  [/^Facture envoyée à un client|^Travail réalisé et terminé/, '400', '70'],
  [/^Petit travail réalisé et encaissé en espèces/, '57', '70'],
];
const ecriture = (phrase: string, montant: number) => {
  const trouvees = ECRITURES.filter(([m]) => m.test(phrase));
  expect(trouvees, phrase).toHaveLength(1);
  return { debit: trouvees[0]![1], credit: trouvees[0]![2], montant };
};

/** Lit l'opération là où l'étudiant la lit : la phrase, la facture ou la ligne de l'extrait. */
function lireOperation(o: OperationComptable, annexes: Annexe[]) {
  const facture = /facture ([RV]-\d+)\. Voir l'annexe/.exec(o.enonce)?.[1];
  if (facture) {
    const pieces = annexes.filter((a) => a.titre === `Facture ${facture}`);
    expect(pieces, facture).toHaveLength(1);
    const blocs = pieces[0]!.pages!.flat();
    expect(enTexte(blocs)).toContain(`du ${o.date}/n`);
    const [detail, total] = (blocs.find((b) => b.type === 'tableau') as Extract<Bloc, { type: 'tableau' }>).lignes as [string[], string[]];
    expect(detail[1]).toBe(total[1]);
    const recue = /^Réception/.test(o.enonce);
    expect(facture.startsWith(recue ? 'R' : 'V')).toBe(true);
    // Une facture reçue vient d'un tiers ; une facture envoyée porte le nom de l'entreprise.
    expect(/Adressée à : Client/.test(enTexte(blocs))).toBe(!recue);
    return ecriture(detail[0]!, cent(detail[1]!));
  }
  if (/Voir l'extrait de compte/.test(o.enonce)) {
    const extrait = annexes.find((a) => a.id === 'extrait')!;
    const lignes = extrait.pages!.flat().flatMap((b) => (b.type === 'tableau' ? b.lignes : [])).filter((l) => l[0] === o.date);
    expect(lignes, `extrait au ${o.date}`).toHaveLength(1);
    const e = ecriture(lignes[0]![1]!, cent(lignes[0]![2]!));
    expect(lignes[0]![2]!.startsWith('+') ? e.debit : e.credit).toBe('55');
    return e;
  }
  const m = montants(o.enonce);
  expect(m, o.enonce).toHaveLength(1);
  return ecriture(o.enonce, m[0]!);
}

/** Vérifie la partie « opérations » : ouverture lue à l'écran, écritures, soldes, trésorerie et bilan final. */
function controlerCompta(enonce: Bloc[], annexes: Annexe[], r: Resolution, ou: string) {
  const numero = (cle: string) => r.comptes.find((c) => c.cle === cle)!.numeros[0]!;
  const comptes: Record<string, number> = {};
  const bouger = (n: string, m: number) => (comptes[n] = (comptes[n] ?? 0) + m);
  const depart = enonce.find((b): b is Extract<Bloc, { type: 'bilan' }> => b.type === 'bilan');
  const balance = annexes.find((a) => a.genre === 'balance');
  const lus: Record<string, number> = {};
  if (depart) {
    for (const [cote, signe] of [[depart.actif, 1], [depart.passif, -1]] as const)
      for (const groupe of cote)
        for (const ligne of groupe.lignes) {
          const [n, rubrique] = NOMS[ligne.intitule]!;
          expect(rubrique, `${ou} : ${ligne.intitule}`).toBe(groupe.intitule);
          lus[n] = signe * Math.round(ligne.montant! * 100);
        }
  } else if (balance) {
    for (const [nom, d, c] of (balance.pages![0]![0] as Extract<Bloc, { type: 'tableau' }>).lignes as [string, string, string][]) {
      const [n, rubrique] = NOMS[nom]!;
      expect(estActif(rubrique) ? c : d, `${ou} : ${nom}`).toBe('');
      lus[n] = d ? cent(d) : -cent(c);
    }
    const solde = /Solde au 01\/01\/n : \+ ([^€]+)€/.exec(enTexte(annexes.find((a) => a.id === 'extrait')!.pages!.flat()))!;
    expect(cent(solde[1]!), `${ou} : solde de l'extrait`).toBe(lus['55']);
  }
  expect(Object.values(lus).reduce((a, b) => a + b, 0), `${ou} : ouverture`).toBe(0);
  expect(Object.fromEntries(r.ouverture.map((o) => [numero(o.cle), o.montant])), ou).toEqual(Object.fromEntries(Object.entries(lus).map(([n, m]) => [n, Math.abs(m)])));
  for (const [n, m] of Object.entries(lus)) bouger(n, m);

  let veille = 0;
  for (const [i, o] of r.operations.entries()) {
    const jour = Number(/^(\d\d)\/01$/.exec(o.date)![1]);
    expect(jour > veille && jour <= 31, `${ou} : date ${o.date}`).toBe(true);
    veille = jour;
    expect(o.numero, ou).toBe(String(i + 1));
    expect(enTexte(enonce), ou).toContain(`**(${o.numero})** ${o.date} : ${o.enonce}`);
    const e = lireOperation(o, annexes);
    expect(o.lignes.map((l) => [numero(l.cle), l.sens, l.montant]), `${ou} : ${o.enonce}`).toEqual([[e.debit, 'D', e.montant], [e.credit, 'C', e.montant]]);
    bouger(e.debit, e.montant);
    bouger(e.credit, -e.montant);
    // Une caisse ou une banque à découvert, ou un client qui paie trop, rendrait l'histoire impossible.
    if (Object.keys(lus).length > 0) for (const n of ['55', '57', '400']) expect(comptes[n]!, `${ou} : ${n} après (${o.numero})`).toBeGreaterThanOrEqual(0);
    if (comptes['440'] !== undefined && lus['440']) expect(comptes['440'], `${ou} : fournisseurs après (${o.numero})`).toBeLessThanOrEqual(0);
    if (lus['17']) expect(comptes['17']!, `${ou} : emprunt`).toBeLessThanOrEqual(0);
  }
  expect(Object.fromEntries([...soldes(r)].map(([cle, m]) => [numero(cle), m])), `${ou} : soldes`).toEqual(comptes);
  const charges = Object.entries(comptes).reduce((t, [n, m]) => t + (n[0] === '6' ? m : 0), 0);
  const produits = Object.entries(comptes).reduce((t, [n, m]) => t - (n[0] === '7' ? m : 0), 0);
  if (r.travaux.includes('bilan')) {
    const attendu = Object.entries(comptes).filter(([n, m]) => !/^[67]/.test(n) && m !== 0).map(([n, m]) => [n, RUBRIQUE_DE.get(n)!, Math.abs(m)]);
    if (produits !== charges) attendu.push(['resultat', PROPRES!, produits - charges]);
    const recu = postesBilan(r).map((p) => [p.cle === 'resultat' ? 'resultat' : numero(p.cle), TITRES[p.rubrique], p.montant]);
    expect(recu.map(String).sort(), `${ou} : bilan final`).toEqual(attendu.map(String).sort());
  }
  return { charges, produits };
}
const TITRES = { immobilises: IMMO!, circulants: CIRC!, propres: PROPRES!, long: LONG!, court: COURT! };

function controler(id: string, enonce: Bloc[], annexes: Annexe[], r: Resolution, ou: string) {
  const tout = enTexte([...enonce, ...annexes.flatMap((a) => a.pages?.flat() ?? [])]);
  expect(tout, ou).not.toMatch(/undefined|NaN|null|\[object/);
  for (const m of montants(tout)) expect(m, ou).toBeGreaterThan(0);
  const donnees = new Map(r.questions.map((q) => [q.id, typeof q.attendu === 'number' ? q.attendu : q.attendu.join('|')]));
  const attendues: Record<string, number | string> = {};
  if (id === 'bilan-classer') {
    for (const q of r.questions) {
      const rubrique = CLASSEMENT.find(([m]) => m.test(q.intitule))?.[1];
      expect(rubrique, q.intitule).toBeDefined();
      expect(q.choix, q.intitule).toContain(rubrique);
      attendues[q.id] = rubrique!;
    }
  } else if (id === 'bilan-capital') {
    const { actif, dettes } = lirePatrimoine(enonce);
    Object.assign(attendues, { 'total-actif': actif, 'total-dettes': dettes, capital: actif - dettes });
    expect(actif - dettes, ou).toBeGreaterThan(0);
  } else if (id === 'bilan-construire') {
    const { postes, actif, dettes } = lirePatrimoine(enonce);
    const camionnette = /camionnette de ([\d\s\u202f\u00a0]+,\d\d)/.exec(tout);
    let [a, d] = [actif, dettes];
    if (camionnette) {
      const prix = cent(camionnette[1]!);
      expect(tout).toContain('Elle en a déjà payé la moitié');
      postes.push(['24', IMMO!, prix], ['440', COURT!, prix / 2]);
      [a, d] = [a + prix, d + prix / 2];
    }
    postes.push(['10', PROPRES!, a - d]);
    expect(r.aCalculer).toBe('capital');
    expect(a - d, ou).toBeGreaterThan(0);
    const recu = postesBilan(r).map((p) => [r.comptes.find((c) => c.cle === p.cle)!.numeros[0]!, TITRES[p.rubrique], p.montant]);
    expect(recu.map(String).sort(), ou).toEqual(postes.map(String).sort());
    // La maison privée est annoncée, et reste hors du bilan.
    const maison = /maison estimée à ([\d\s\u202f\u00a0]+,\d\d)/.exec(tout);
    expect(r.intrus.map((i) => i.montant), ou).toEqual(maison ? [cent(maison[1]!)] : []);
  } else if (id === 'comptes-solde') {
    const tableaux = enonce.filter((b): b is Extract<Bloc, { type: 'tableau' }> => b.type === 'tableau');
    expect(r.questions, ou).toHaveLength(tableaux.length * 2);
    for (const t of tableaux) {
      const [deb, cre] = [0, 1].map((c) => t.lignes.reduce((s, l) => s + (l[c] ? cent(l[c]!) : 0), 0)) as [number, number];
      const [montant, sens] = r.questions.filter((q) => q.intitule.startsWith(`${t.legende} : `)) as [Resolution['questions'][0], Resolution['questions'][0]];
      attendues[montant.id] = Math.abs(deb - cre);
      attendues[sens.id] = deb > cre ? 'Solde débiteur (SD)' : deb < cre ? 'Solde créditeur (SC)' : 'Compte soldé';
      // Un compte d'actif ne peut pas devenir créditeur, ni une dette débitrice.
      expect(estActif(NOMS[t.legende!]![1]) ? deb >= cre : cre >= deb, `${ou} : ${t.legende}`).toBe(true);
    }
  } else {
    const { charges, produits } = controlerCompta(enonce, annexes, r, ou);
    if (id === 'synthese-documents') Object.assign(attendues, { charges, produits, resultat: Math.abs(produits - charges), 'sens-resultat': produits > charges ? 'Bénéfice' : 'Perte' });
  }
  expect(Object.fromEntries(donnees), ou).toEqual(attendues);
}
function lirePatrimoine(enonce: Bloc[]) {
  const postes: [string, Rubrique, number][] = [];
  for (const element of enonce.flatMap((b) => (b.type === 'liste' ? b.elements : []))) {
    const trouves = PATRIMOINE.filter(([m]) => m.test(element));
    expect(trouves, element).toHaveLength(1);
    postes.push([trouves[0]![1], trouves[0]![2], montants(element)[0]!]);
  }
  const somme = (actif: boolean) => postes.reduce((t, [, r, m]) => t + (estActif(r) === actif ? m : 0), 0);
  return { postes, actif: somme(true), dettes: somme(false) };
}

describe('second calcul des neuf premiers types', () => {
  const cas = ANCIENS.flatMap((id) => modeleDe(id)!.difficultes.map((d) => [id, d] as const));
  it.each(cas)(`%s, niveau %i : ${TIRAGES} tirages recalculés depuis l'énoncé`, (id, difficulte) => {
    for (let g = 1; g <= TIRAGES; g++) {
      const graine = g * 7919 + 13;
      const e = genererExercice(modeleDe(id)!, difficulte as Difficulte, graine);
      controler(id, e.enonce, e.annexes ?? [], e.resolution, `${id} niveau ${difficulte}, graine ${graine}`);
    }
  });
});

describe('huit premiers examens', () => {
  const SEULS: Record<string, string> = { 'examen-journal-1': 'journal-passer', 'examen-journal-sans-pcmn': 'journal-grand-livre', 'examen-synthese-1': 'cycle-complet', 'examen-synthese-2': 'synthese-documents' };
  const titres = new Map(ANCIENS.map((id) => [modeleDe(id)!.titre, id]));
  const examens = validerPaquet(publie).matieres.flatMap((m) => m.examens ?? []);
  it.each(['examen-bilan-1', 'examen-comptes-1', 'examen-journal-1', 'examen-journal-sans-pcmn', 'examen-synthese-1', 'examen-synthese-2', 'examen-blanc-1', 'examen-blanc-2'])('%s', (nom) => {
    const examen = examens.find((e) => e.id === nom)!;
    const r = examen.resolution!.solution;
    const parties: { id: string; blocs: Bloc[] }[] = SEULS[nom] ? [{ id: SEULS[nom], blocs: [] }] : [];
    for (const bloc of examen.enonce) {
      const titre = bloc.type === 'texte' ? /^\*\*Partie \d+\. (.+)\*\*$/.exec(bloc.texte)?.[1] : undefined;
      if (titre) parties.push({ id: titres.get(titre)!, blocs: [] });
      else parties.at(-1)!.blocs.push(bloc);
    }
    const prises = new Set<string>();
    for (const { id, blocs } of parties) {
      const PREFIXE: Record<string, RegExp> = { 'bilan-classer': /^classer-/, 'comptes-solde': /^solde-/, 'synthese-documents': /^(charges|produits|resultat|sens-resultat)$/ };
      const questions = r.questions.filter((q) => PREFIXE[id]?.test(q.id));
      for (const q of questions) prises.add(q.id);
      controler(id, blocs, examen.annexes ?? [], { ...r, questions }, nom);
    }
    expect(prises.size, nom).toBe(r.questions.length);
  });
});
