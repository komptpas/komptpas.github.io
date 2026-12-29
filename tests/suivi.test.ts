import { beforeEach, describe, expect, it } from 'vitest';
import publie from '../src/contenus/komptpas-b1.json';
import { validerPaquet } from '../src/contenu/validation';
import { Enregistreur } from '../src/coordination/enregistreur';
import { basculerListe, chargerEssai, chargerSuivi, commencer, devoiler, devoilerExercice, exerciceDuCours, noterCorrigeLu, reclasserReponsesVides, terminer, trouverExercice, conserverExercice } from '../src/coordination/exercices';
import { appliquerOperations, lister, type Operation } from '../src/donnees/depot';
import { creerProfil } from '../src/donnees/profils';
import type { Tentative } from '../src/donnees/modeles';
import {
  ajouter,
  alignerComptes,
  bureauInitial,
  contientTravail,
  creerElement,
  deplacerFeuille,
  differenceBilan,
  dupliquer,
  dupliquerFeuille,
  modifier,
  nouvelleFeuille,
  supprimerElements,
  supprimerFeuille,
  uneSeuleFenetre,
} from '../src/metier/bureau/contenu';
import type { Bilan, CompteT, ContenuBureau, TableauReponses } from '../src/metier/bureau/types';
import { corriger, noter } from '../src/metier/correction/corriger';
import { travailDeReference } from '../src/metier/correction/reference';
import { debloquer, exempleDifferent, reduireA } from '../src/metier/exercices/aide';
import { combinaisonPossible, combinerExercices, genererExercice, verifierExercice } from '../src/metier/exercices/generation';
import { MODELES, modeleDe } from '../src/metier/exercices/modeles';
import type { Exercice } from '../src/metier/exercices/types';
import { valeur } from '../src/metier/montants';
import { occurrences } from '../src/metier/suivi/erreurs';
import { creerSauvegarde } from '../src/sauvegarde/export';
import { appliquerRestauration, ouvrirSauvegarde, preparerRestauration } from '../src/sauvegarde/restauration';
import { navigateurVierge } from './outils';

const capital = (graine = 5) => genererExercice(modeleDe('bilan-capital')!, 2, graine);
const rang = (contenu: ContenuBureau) => contenu.feuilles.map((f) => f.id);

describe('bureau', () => {
  it('ne garde qu’une fenêtre ouverte sur téléphone, sans perdre les autres réglages', () => {
    const { vue } = bureauInitial(capital(), 'x');
    const enonce = { ...vue.enonce, etat: 'agrandi' as const };
    const avant = { ...vue, enonce, aide: { ...vue.aide, ouverte: false } };
    const apres = uneSeuleFenetre(avant, { ...avant, aide: { ...avant.aide, ouverte: true } });
    expect([apres.aide.ouverte, apres.enonce.etat, apres.enonce.x]).toEqual([true, 'ferme', enonce.x]);
    expect(uneSeuleFenetre(avant, { ...avant, zoom: 2 })).toEqual({ ...avant, zoom: 2 });
  });
  const feuille = nouvelleFeuille('blanche');
  const vide: ContenuBureau = { feuilles: [feuille], elements: [] };

  it('prépare les feuilles demandées par chaque modèle, sans réponse', () => {
    for (const modele of MODELES) {
      const exercice = genererExercice(modele, modele.difficultes.at(-1)!, 3);
      const { contenu } = bureauInitial(exercice, 'x');
      expect(contenu.feuilles.length).toBeGreaterThan(0);
      expect(contenu.elements.some(contientTravail), modele.id).toBe(false);
      if (exercice.resolution.questions.length > 0) expect(contenu.elements.some((e) => e.type === 'reponses')).toBe(true);
    }
  });

  it('place une série de comptes sans les superposer, la duplique et l’aligne', () => {
    let contenu = vide;
    for (let i = 0; i < 6; i++) contenu = ajouter(contenu, creerElement('compteT', feuille.id), new Map());
    const places = contenu.elements.map((e) => `${e.x}/${e.y}`);
    expect(new Set(places).size).toBe(6);
    const premier = contenu.elements[0]!;
    contenu = modifier(contenu, premier.id, { intitule: 'Banque', x: 311, y: 207 } as Partial<CompteT>);
    const avec = dupliquer(contenu, contenu.elements[0]!, feuille.id, new Map());
    expect(avec.elements).toHaveLength(7);
    expect(avec.elements.at(-1)).toMatchObject({ intitule: 'Banque' });
    expect(avec.elements.at(-1)!.id).not.toBe(premier.id);
    const alignes = alignerComptes(avec, feuille.id, new Map()).elements;
    expect(new Set(alignes.map((e) => `${e.x}/${e.y}`)).size).toBe(7);
    expect(supprimerElements(avec, [premier.id]).elements).toHaveLength(6);
  });

  it('duplique, déplace et supprime une feuille avec son contenu', () => {
    const seconde = nouvelleFeuille('lignee');
    let contenu: ContenuBureau = { feuilles: [feuille, seconde], elements: [creerElement('journal', feuille.id)] };
    contenu = dupliquerFeuille(contenu, feuille.id);
    expect(contenu.feuilles).toHaveLength(3);
    expect(contenu.elements).toHaveLength(2);
    expect(new Set(contenu.elements.map((e) => e.id)).size).toBe(2);
    const avant = rang(contenu);
    expect(rang(deplacerFeuille(contenu, avant[0]!, 1))).toEqual([avant[1], avant[0], avant[2]]);
    const sans = supprimerFeuille(contenu, feuille.id);
    expect(sans.elements).toHaveLength(1);
    expect(supprimerFeuille({ feuilles: [feuille], elements: [] }, feuille.id).feuilles).toHaveLength(1);
  });

  it('mesure seulement la différence d’un bilan', () => {
    const bilan = creerElement('bilanSimple', feuille.id) as Bilan;
    const poste = (montant: string) => ({ genre: 'poste' as const, intitule: '', montant });
    expect(differenceBilan({ ...bilan, actif: [poste('1 000,00')], passif: [poste('900')] }, valeur)).toBe(10_000);
  });
});

describe('combinaisons et aide', () => {
  it('combine des compétences compatibles et refuse deux grands travaux', () => {
    expect(combinaisonPossible(['bilan-classer'])).toBe(false);
    expect(combinaisonPossible(['bilan-construire', 'journal-passer'])).toBe(false);
    expect(combinaisonPossible(['tva-calculer', 'tva-journal'])).toBe(true);
    expect(combinaisonPossible(['tva-calculer', 'b2-regularisation-choisir'])).toBe(false);
    for (let graine = 1; graine < 30; graine++) {
      const exercice = combinerExercices(['bilan-classer', 'comptes-solde', 'journal-passer'], 3, graine);
      expect(() => verifierExercice(exercice)).not.toThrow();
      expect(exercice.origine).toBe('combinaison');
      expect(new Set(exercice.resolution.questions.map((q) => q.id)).size).toBe(exercice.resolution.questions.length);
      expect(corriger(exercice, travailDeReference(exercice)).erreurs).toEqual([]);
    }
  });

  it('ne donne jamais la réponse de l’exercice en cours', () => {
    for (const modele of MODELES) {
      const exercice = genererExercice(modele, modele.difficultes[0]!, 8);
      expect(exempleDifferent(exercice), modele.id).not.toBeNull();
      const conseils = debloquer(exercice, bureauInitial(exercice, 'x').contenu).join(' ');
      expect(conseils.length).toBeGreaterThan(10);
      expect(conseils).not.toMatch(/\d ?€|juste|faux/);
    }
  });

  it('réduit un exercice à une seule opération, corrigeable', () => {
    const exercice = genererExercice(modeleDe('journal-passer')!, 2, 4);
    const reduit = reduireA(exercice, `journal:${exercice.resolution.operations[1]!.id}`)!;
    expect(reduit.resolution.operations).toHaveLength(1);
    expect(corriger(reduit, travailDeReference(reduit)).erreurs).toEqual([]);
    expect(reduireA(exercice, 'bilan:absent')).toBeNull();
  });
});

describe('essais et erreurs', () => {
  beforeEach(navigateurVierge);

  async function preparer() {
    const profil = await creerProfil('Camille');
    return { id: profil.id, enregistreur: new Enregistreur((operations) => appliquerOperations(profil.id, operations)) };
  }
  type Contexte = Awaited<ReturnType<typeof preparer>>;

  /** Fait un essai : solution complète, sauf la question indiquée. */
  async function essayer({ id, enregistreur }: Contexte, exercice: Exercice, fausse?: string, options: Partial<Parameters<typeof commencer>[2]> = {}) {
    const essai = await commencer(enregistreur, exercice, { mode: 'autonome', ...options });
    const { travail } = (await chargerEssai(id, essai))!;
    const contenu = structuredClone(travailDeReference(exercice));
    const reponses = contenu.elements.find((e): e is TableauReponses => e.type === 'reponses')!;
    if (fausse) reponses.valeurs[fausse] = '1,00';
    enregistreur.programmer({ type: 'mettre', magasin: 'travaux', valeur: { ...travail, contenu } as { id: string } });
    await terminer(id, enregistreur, essai);
    return essai;
  }
  const etats = async (id: string) => (await chargerSuivi(id)).erreurs.map((e) => e.etat);

  it('corrige une erreur par un nouvel essai réussi et garde tout l’historique', async () => {
    const contexte = await preparer();
    await essayer(contexte, capital(), 'capital');
    expect(await etats(contexte.id)).toEqual(['aCorriger']);
    await essayer(contexte, capital());
    const suivi = await chargerSuivi(contexte.id);
    expect(suivi.erreurs[0]!.etat).toBe('corrigee');
    expect(suivi.erreurs[0]!.historique.map((h) => h.type)).toEqual(['commise', 'corrigee']);
    expect(suivi.tentatives).toHaveLength(2);
    await essayer(contexte, capital(), 'capital');
    expect((await chargerSuivi(contexte.id)).erreurs[0]!.historique).toHaveLength(3);
  });

  it('exige une variante quand la solution a été vue', async () => {
    const contexte = await preparer();
    const essai = await essayer(contexte, capital(), 'capital');
    await devoiler(contexte.id, (await chargerEssai(contexte.id, essai))!.correction!, 3);
    await essayer(contexte, capital());
    expect(await etats(contexte.id)).toEqual(['aCorriger']);
    await essayer(contexte, capital(77));
    expect(await etats(contexte.id)).toEqual(['corrigee']);
  });

  it('compte la solution complète comme vue pour toutes les erreurs du même exercice, et pour lui seul', async () => {
    const contexte = await preparer();
    const exercice = capital();
    const autre = exercice.resolution.questions.find((q) => q.id !== 'capital')!.id;
    await essayer(contexte, exercice, autre);
    await essayer(contexte, reduireA(exercice, 'reponse:capital')!, 'capital');
    const ailleurs = MODELES.filter((m) => m.id !== 'bilan-capital').map((m) => genererExercice(m, m.difficultes[0]!, 3)).find((e) => typeof e.resolution.questions[0]?.attendu === 'number')!;
    await essayer(contexte, ailleurs, ailleurs.resolution.questions[0]!.id);
    const reduite = (await chargerSuivi(contexte.id)).erreurs.find((e) => e.constat.cle === 'reponse:capital')!;
    expect(reduite.exercice.id).toContain('~');
    await devoilerExercice(contexte.id, reduite.exercice.id);
    const { erreurs, corrections } = await chargerSuivi(contexte.id);
    const ouvertes = erreurs.filter((e) => e.etat === 'aCorriger' && e.exercice.famille === 'bilan-capital');
    expect(ouvertes).toHaveLength(2);
    const intactes = erreurs.filter((e) => e.exercice.famille === ailleurs.famille);
    expect(intactes.length).toBeGreaterThan(0);
    expect(intactes.every((e) => !e.solutionVueLe)).toBe(true);
    for (const e of ouvertes) {
      expect(e.solutionVueLe).toBeTruthy();
      expect(corrections.get(e.tentativeId)!.revele[e.constat.cle]).toBe(3);
    }
  });

  it('reprend un travail corrigé sans toucher à l’essai d’origine', async () => {
    const contexte = await preparer();
    const essai = await essayer(contexte, capital(), 'capital');
    const origine = (await chargerEssai(contexte.id, essai))!;
    const reprise = await commencer(contexte.enregistreur, origine.tentative.exercice, { mode: 'autonome', origine });
    const lu = (await chargerEssai(contexte.id, reprise))!;
    expect(lu.tentative).toMatchObject({ type: 'correction', origineId: essai });
    expect(lu.travail.contenu).toEqual(origine.travail.contenu);
    expect((await chargerEssai(contexte.id, essai))!.tentative.termineeLe).toBeTruthy();
  });

  it('compte comme vue une solution ouverte dans le cours pendant l’essai', async () => {
    const contexte = await preparer();
    const { id, enregistreur } = contexte;
    const exercice = { ...capital(), origine: 'cours' as const, generation: undefined };
    const essai = await commencer(enregistreur, exercice, { mode: 'autonome' });
    const { travail } = (await chargerEssai(id, essai))!;
    const contenu = structuredClone(travailDeReference(exercice));
    contenu.elements.find((e): e is TableauReponses => e.type === 'reponses')!.valeurs.capital = '1,00';
    enregistreur.programmer({ type: 'mettre', magasin: 'travaux', valeur: { ...travail, contenu } as { id: string } });
    await new Promise((r) => setTimeout(r, 5));
    await noterCorrigeLu(id, exercice.id);
    await terminer(id, enregistreur, essai);
    const suivi = await chargerSuivi(id);
    expect(suivi.tentatives[0]!.aides.at(-1)?.type).toBe('solution');
    expect(suivi.erreurs.every((e) => e.solutionVueLe)).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    await essayer(contexte, exercice);
    expect(new Set(await etats(id))).toEqual(new Set(['corrigee']));
  });

  it('garde l’heure de fin prévue pour un examen rouvert trop tard et ne le corrige qu’une fois', async () => {
    const contexte = await preparer();
    const { id, enregistreur } = contexte;
    const essai = await commencer(enregistreur, capital(), { mode: 'examen', minutes: 10 });
    const echeance = '2026-01-01T10:00:00.000Z';
    const { tentative } = (await chargerEssai(id, essai))!;
    await appliquerOperations(id, [{ type: 'mettre', magasin: 'tentatives', valeur: { ...tentative, echeance } } as Operation]);
    await terminer(id, enregistreur, essai);
    await terminer(id, enregistreur, essai);
    const fini = (await chargerEssai(id, essai))!;
    expect(fini.tentative.termineeLe).toBe(echeance);
    expect((await chargerSuivi(id)).erreurs.every((e) => e.historique.length === 1)).toBe(true);
  });

  it('n’ajoute rien à Mes erreurs pour un essai vide, abandonné, recommencé ou validé plusieurs fois', async () => {
    const contexte = await preparer();
    const { id, enregistreur } = contexte;
    const vide = await commencer(enregistreur, capital(), { mode: 'autonome' });
    await terminer(id, enregistreur, vide);
    await terminer(id, enregistreur, vide);
    const examen = await commencer(enregistreur, capital(), { mode: 'examen', minutes: 10 });
    await terminer(id, enregistreur, examen);
    await commencer(enregistreur, capital(), { mode: 'autonome' }); // abandonné
    const suivi = await chargerSuivi(id);
    expect(suivi.erreurs).toEqual([]);
    expect(suivi.resultats.size).toBe(0);
    expect(suivi.tentatives).toHaveLength(3);
    // Une vraie erreur reste, même si l'exercice est ensuite recommencé puis validé vide.
    await essayer(contexte, capital(), 'capital');
    await terminer(id, enregistreur, await commencer(enregistreur, capital(), { mode: 'autonome' }));
    const [erreur] = (await chargerSuivi(id)).erreurs;
    expect(erreur).toMatchObject({ etat: 'aCorriger' });
    expect(erreur!.historique).toHaveLength(1);
  });

  it('ne compte pas une seconde fois une erreur laissée telle quelle dans une reprise', async () => {
    const contexte = await preparer();
    const origine = (await chargerEssai(contexte.id, await essayer(contexte, capital(), 'capital')))!;
    const reprise = await commencer(contexte.enregistreur, capital(), { mode: 'autonome', origine });
    await terminer(contexte.id, contexte.enregistreur, reprise);
    const [erreur] = (await chargerSuivi(contexte.id)).erreurs;
    expect(erreur!.tentativeId).toBe(reprise);
    expect(erreur!.historique).toHaveLength(1);
  });

  it('range à part les réponses vides comptées par une ancienne version, sans rien effacer', async () => {
    const contexte = await preparer();
    const { id, enregistreur } = contexte;
    const vraie = await essayer(contexte, capital(), 'capital');
    const vide = await commencer(enregistreur, capital(), { mode: 'autonome' });
    await terminer(id, enregistreur, vide);
    // Données telles que les écrivait la version 0.5.1.
    const { corrections, erreurs } = await chargerSuivi(id);
    const ancienne = corrections.get(vide)!;
    const fausses = ancienne.nonFaits!;
    const { nonFaits: _a, ...vraieCorrection } = corrections.get(vraie)!;
    const { nonFaits: _b, ...videCorrection } = ancienne;
    const reelle = erreurs[0]!;
    const evenement = { type: 'commise' as const, le: '2026-12-28T10:00:00.000Z', tentativeId: vide };
    const operations: Operation[] = [
      { type: 'mettre', magasin: 'corrections', valeur: vraieCorrection as { id: string } },
      { type: 'mettre', magasin: 'corrections', valeur: { ...videCorrection, points: ancienne.points.map((p) => (p.etat === 'absent' ? { ...p, etat: 'faux' } : p)), erreurs: fausses } as { id: string } },
      ...fausses.map((constat): Operation => {
        const idErreur = `${capital().famille}|${constat.cle}`;
        const avant = idErreur === reelle.id ? reelle.historique : [];
        return { type: 'mettre', magasin: 'erreurs', valeur: { ...reelle, id: idErreur, constat, tentativeId: vide, historique: [...avant, evenement] } as { id: string } };
      }),
    ];
    await appliquerOperations(id, operations);
    const travaux = await lister('travaux', id);
    const note = noter((await chargerSuivi(id)).corrections.get(vide)!);
    expect((await chargerSuivi(id)).erreurs).toHaveLength(fausses.length);

    await reclasserReponsesVides(id);
    const apres = await chargerSuivi(id);
    expect(apres.erreurs).toHaveLength(fausses.length);
    const restantes = apres.erreurs.filter((e) => e.etat !== 'ecartee');
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ etat: 'aCorriger', tentativeId: vraie, constat: { reponse: '1,00' } });
    expect(restantes[0]!.historique).toHaveLength(2);
    expect(occurrences(restantes[0]!)).toBe(1);
    expect(noter(apres.corrections.get(vide)!)).toEqual(note);
    expect(await lister('travaux', id)).toEqual(travaux);
    await reclasserReponsesVides(id);
    expect((await chargerSuivi(id)).erreurs).toEqual(apres.erreurs);
  });

  it('sépare favoris et à refaire, et retrouve un exercice généré', async () => {
    const { id, enregistreur } = await preparer();
    const exercice = capital();
    conserverExercice(enregistreur, exercice);
    await enregistreur.vider();
    await basculerListe(id, 'favoris', exercice, false);
    await basculerListe(id, 'aRefaire', exercice, false);
    await basculerListe(id, 'favoris', exercice, true);
    const suivi = await chargerSuivi(id);
    expect(suivi.listes.map((l) => l.liste)).toEqual(['aRefaire']);
    expect(await trouverExercice(suivi, id, exercice.id)).toEqual(exercice);
    expect((await chargerSuivi((await creerProfil('Autre')).id)).listes).toEqual([]);
  });

  it('propose des suggestions liées aux erreurs', async () => {
    const contexte = await preparer();
    await essayer(contexte, capital(), 'capital');
    const { suggestions } = await chargerSuivi(contexte.id);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    expect(suggestions.every((s) => s.raison && (s.chemin || s.modele))).toBe(true);
  });

  it('retrouve essais, feuilles, corrections et erreurs après une sauvegarde chiffrée', async () => {
    const contexte = await preparer();
    const essai = await essayer(contexte, capital(), 'capital');
    const avant = await Promise.all((['tentatives', 'travaux', 'corrections', 'erreurs'] as const).map((m) => lister<Tentative>(m, contexte.id)));
    const fichier = await creerSauvegarde(contexte.id, 'phrase de test été');
    await navigateurVierge();
    const prete = await preparerRestauration(await ouvrirSauvegarde(fichier), 'phrase de test été');
    const profil = await appliquerRestauration(prete, { mode: 'nouveau', nom: 'Copie' });
    const apres = await Promise.all((['tentatives', 'travaux', 'corrections', 'erreurs'] as const).map((m) => lister<Tentative>(m, profil.id)));
    const sansProfil = (l: object[][]) => l.map((m) => m.map((v) => ({ ...v, profilId: '' })));
    expect(sansProfil(apres)).toEqual(sansProfil(avant));
    expect((await chargerEssai(profil.id, essai))!.correction!.erreurs).toHaveLength(1);
  });
});

describe('solutions structurées des cours', () => {
  it('refuse une solution incohérente et accepte une solution juste', () => {
    const paquet = structuredClone(publie) as unknown as { matieres: { chapitres: { exercices: unknown[] }[] }[] };
    const { resolution } = genererExercice(modeleDe('bilan-construire')!, 2, 6);
    const exercice = {
      id: 'e1', numero: '1', titre: 'Essai', origine: 'komptpas', competences: ['bilan-construire-complet'],
      enonce: [{ type: 'texte', texte: 'Énoncé' }], corrige: { auteur: 'komptpas', blocs: [{ type: 'texte', texte: 'Corrigé' }] },
      resolution: { difficulte: 2, duree: 10, consigne: 'Consigne', methode: ['Étape'], solution: resolution },
    };
    paquet.matieres[0]!.chapitres[0]!.exercices = [exercice];
    const valide = validerPaquet(structuredClone(paquet));
    const matiere = valide.matieres[0]!;
    expect(exerciceDuCours(matiere.chapitres[0]!.exercices[0]!, matiere, 'bilan')?.origine).toBe('cours');
    exercice.resolution.solution.ouverture[0]!.montant += 100;
    expect(() => validerPaquet(paquet)).toThrow();
  });
});
