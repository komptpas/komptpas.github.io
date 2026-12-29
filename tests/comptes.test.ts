/** Numéros de comptes : ce qui est accepté, ce qui est refusé, et les exceptions voulues. */
import { describe, expect, it } from 'vitest';
import pcmn from '../src/contenus/pcmn.json';
import { corriger } from '../src/metier/correction/corriger';
import { NUMEROS_OFFICIELS } from '../src/metier/correction/numerosOfficiels';
import { numeroCompatible } from '../src/metier/correction/reconnaissance';
import { travailDeReference } from '../src/metier/correction/reference';
import type { CompteT, Journal } from '../src/metier/bureau/types';
import { genererExercice } from '../src/metier/exercices/generation';
import { modeleDe } from '../src/metier/exercices/modeles';
import { MODELES_SUITE } from '../src/metier/exercices/modelesSuite';
import { POSTES } from '../src/metier/exercices/postes';
import type { CompteUtilise } from '../src/metier/exercices/types';

const officiels = pcmn.comptes.filter((c) => /^[1-9]/.test(c.numero));

describe('numéros de comptes', () => {
  it('suit la liste officielle du PCMN', () => {
    expect(NUMEROS_OFFICIELS.split(' ')).toEqual(officiels.filter((c) => /^[1-9]\d/.test(c.numero)).map((c) => c.numero.replace(' à ', '-')));
  });
  it('accepte un compte précis, son groupe et ses subdivisions', () => {
    const oui: [string, string[]][] = [['400', ['400', '40']], ['40001', ['400', '40']], ['40', ['400', '40']], ['704', ['700', '70']], ['551', ['550', '55']], ['1647', ['164', '16']], ['243', ['241', '24']], ['613', ['614', '61']], ['349', ['349', '3409']], ['3409', ['349', '3409']]];
    for (const [n, liste] of oui) expect(numeroCompatible(n, liste), `${n} ${liste}`).toBe(true);
  });
  it('refuse un autre compte du même groupe', () => {
    const non: [string, string[]][] = [['163', ['164', '16']], ['637', ['638', '662', '63']], ['621', ['620', '62']], ['407', ['400', '40']], ['491', ['490', '49']], ['708', ['700', '70']], ['6301', ['6302', '630', '63']], ['24', ['2409', '249']], ['2409', ['24']], ['400', ['409']], ['40', ['409']]];
    for (const [n, liste] of non) expect(numeroCompatible(n, liste), `${n} ${liste}`).toBe(false);
  });
  it('accepte le groupe d’un compte de correction seulement si son nom le dit', () => {
    expect(numeroCompatible('24', ['2419', '249'], 'Amortissements actés sur matériel roulant')).toBe(true);
    expect(numeroCompatible('40', ['409'], 'Réductions de valeur actées')).toBe(true);
    expect(numeroCompatible('24', ['2419', '249'], 'Mobilier et matériel roulant')).toBe(false);
    expect(numeroCompatible('24', ['2419', '249'])).toBe(false);
  });
  it('dit qu’un compte est mal numéroté, et non qu’il n’est pas ouvert', () => {
    const exercice = genererExercice(modeleDe('cycle-complet')!, 4, 21);
    const travail = travailDeReference(exercice);
    const compte = travail.elements.find((e): e is CompteT => e.type === 'compteT' && e.numero === '221')!;
    compte.numero = '220';
    const { erreurs, nonFaits } = corriger(exercice, travail);
    expect(erreurs.map((e) => [e.cle, e.nature])).toEqual([['ouverture:immeuble', 'compte']]);
    expect(erreurs[0]!.reponse).toContain('220 Constructions');
    expect(erreurs[0]!.attendue).toContain('221 Constructions');
    expect(nonFaits).toEqual([]);
  });
  it('n’accepte, pour les nouveaux exercices, aucun numéro officiel d’un autre sens', () => {
    const cles = new Set(MODELES_SUITE.flatMap((m) => m.difficultes.flatMap((d) => [3, 5, 8, 13].flatMap((g) => genererExercice(m, d, g).resolution.comptes.map((c) => c.cle)))));
    // Variantes voulues : résultat courant ou non récurrent ; TVA récupérée passée en 411 ou en 451.
    const VOULUES: Record<string, string[]> = { plusValue: ['763'], moinsValue: ['663'], dotationLitige: ['662'], tvaRegularisee: ['451'], impots: ['450'] };
    for (const cle of cles) {
      const { numeros } = (POSTES as Record<string, CompteUtilise>)[cle]!;
      const base = numeros[0]!;
      const surplus = officiels
        .map((c) => c.numero.split(' ')[0]!)
        .filter((n) => n.length === 3 && numeroCompatible(n, numeros) && !n.startsWith(base) && !base.startsWith(n))
        // 743 à 749 portent un seul intitulé dans le PCMN : ces numéros se valent.
        .filter((n) => !(VOULUES[cle] ?? []).includes(n) && !(cle === 'loyersRecus' && n === '743'));
      expect(surplus, cle).toEqual([]);
    }
  });
  it('signale un mauvais numéro même si le nom du compte est juste', () => {
    const essais: [string, string, string][] = [['salaire-journal', '620', '621'], ['b2-provisions-risques', '164', '163'], ['b2-provisions-risques', '638', '637'], ['b2-regularisation-journal', '490', '493'], ['fin-exercice-journal', '6302', '6301'], ['b2-creances-douteuses', '407', '400'], ['b2-affecter-resultat', '471', '472'], ['tva-journal', '604', '600']];
    for (const [id, bon, faux] of essais) {
      const modele = modeleDe(id)!;
      const exercice = genererExercice(modele, modele.difficultes.at(-1)!, 21);
      const travail = travailDeReference(exercice);
      const ligne = travail.elements.filter((e): e is Journal => e.type === 'journal').flatMap((j) => j.lignes).find((l) => l.compte === bon);
      expect(ligne, `${id} ${bon}`).toBeDefined();
      ligne!.compte = faux;
      expect(corriger(exercice, travail).erreurs.map((e) => e.nature), `${id} ${faux}`).toEqual(['compte']);
    }
  });
  it('accepte chaque variante annoncée dans une copie complète', () => {
    for (const modele of MODELES_SUITE)
      for (const difficulte of modele.difficultes) {
        const exercice = genererExercice(modele, difficulte, 77);
        const numeros = new Map(exercice.resolution.comptes.map((c) => [c.numeros[0]!, c.numeros]));
        for (const rang of [1, 2]) {
          const travail = travailDeReference(exercice);
          for (const journal of travail.elements.filter((e): e is Journal => e.type === 'journal'))
            for (const ligne of journal.lignes) if (ligne.compte) ligne.compte = numeros.get(ligne.compte)?.[rang] ?? ligne.compte;
          expect(corriger(exercice, travail).erreurs.map((e) => `${e.element} ${e.reponse}`), `${modele.id} ${difficulte} ${rang}`).toEqual([]);
        }
      }
  });
});
