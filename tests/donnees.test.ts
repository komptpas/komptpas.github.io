import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Enregistreur } from '../src/coordination/enregistreur';
import { fermerBase, transaction } from '../src/donnees/base';
import { appliquerOperations, lire, lister, ProfilIndisponible, type Operation } from '../src/donnees/depot';
import { creerProfil, listerProfils, renommerProfil, supprimerProfil } from '../src/donnees/profils';
import { navigateurVierge } from './outils';

const note = (id: string, texte: string): Operation => ({
  type: 'mettre',
  magasin: 'notes',
  valeur: { id, texte } as { id: string },
});

beforeEach(navigateurVierge);

describe('profils', () => {
  it('sépare les données, même avec des identifiants identiques', async () => {
    const [a, b] = [await creerProfil('A'), await creerProfil('B')];
    await appliquerOperations(a.id, [note('n', 'de A')]);
    await appliquerOperations(b.id, [note('n', 'de B')]);
    expect(await lire('notes', a.id, 'n')).toMatchObject({ texte: 'de A' });
    expect((await lister('notes', b.id)).map((n) => (n as unknown as { texte: string }).texte)).toEqual(['de B']);
  });

  it("supprime un profil sans toucher à l'autre", async () => {
    const [a, b] = [await creerProfil('A'), await creerProfil('B')];
    await appliquerOperations(a.id, [note('n', 'de A')]);
    await appliquerOperations(b.id, [note('n', 'de B')]);
    await supprimerProfil(a.id);
    expect((await listerProfils()).map((p) => p.nom)).toEqual(['B']);
    expect(await lister('notes', a.id)).toEqual([]);
    expect(await lister('notes', b.id)).toHaveLength(1);
  });

  it('refuse un nom vide et nettoie les espaces', async () => {
    await expect(creerProfil('   ')).rejects.toThrow();
    const profil = await creerProfil('  Jean   Dupont ');
    expect(profil.nom).toBe('Jean Dupont');
    expect((await renommerProfil(profil.id, 'Jeanne')).nom).toBe('Jeanne');
  });

  it("refuse d'écrire dans un profil supprimé par un autre onglet", async () => {
    const profil = await creerProfil('A');
    await supprimerProfil(profil.id);
    await expect(appliquerOperations(profil.id, [note('n', 'x')])).rejects.toBeInstanceOf(ProfilIndisponible);
    expect(await lister('notes', profil.id)).toEqual([]);
  });
});

describe('écritures', () => {
  it('conserve les données après fermeture du navigateur', async () => {
    const profil = await creerProfil('A');
    await appliquerOperations(profil.id, [note('n', 'gardé')]);
    await fermerBase();
    expect(await lire('notes', profil.id, 'n')).toMatchObject({ texte: 'gardé' });
  });

  it("n'écrit rien si une partie de l'opération échoue", async () => {
    const profil = await creerProfil('A');
    const invalide = { type: 'mettre', magasin: 'notes', valeur: { id: 'b', f: () => 0 } } as unknown as Operation;
    await expect(appliquerOperations(profil.id, [note('a', 'x'), invalide])).rejects.toThrow();
    expect(await lister('notes', profil.id)).toEqual([]);
  });

  it('annule une transaction interrompue', async () => {
    const profil = await creerProfil('A');
    await expect(
      transaction(['notes'], 'readwrite', (tx) => {
        tx.objectStore('notes').put({ profilId: profil.id, id: 'n' });
        throw new Error('coupure');
      }),
    ).rejects.toThrow('coupure');
    expect(await lister('notes', profil.id)).toEqual([]);
  });

  it('distingue le travail des simples réglages pour le rappel de sauvegarde', async () => {
    const profil = await creerProfil('A');
    await appliquerOperations(profil.id, [{ type: 'mettre', magasin: 'parametres', valeur: { id: 'preferences' } }]);
    expect(await lire('parametres', profil.id, 'modification')).toBeUndefined();
    await appliquerOperations(profil.id, [note('n', 'x')]);
    expect(await lire('parametres', profil.id, 'modification')).toBeDefined();
  });
});

describe('enregistrement automatique', () => {
  it("n'annonce « enregistré » qu'après confirmation, et regroupe les modifications", async () => {
    let confirmer = () => {};
    const ecrire = vi.fn((_: Operation[]) => new Promise<void>((resoudre) => (confirmer = resoudre)));
    const enregistreur = new Enregistreur(ecrire, 5);
    enregistreur.programmer(note('n', '1'));
    enregistreur.programmer(note('n', '2'));
    const fin = enregistreur.vider();
    await Promise.resolve();
    expect(enregistreur.etat).toBe('enCours');
    confirmer();
    expect(await fin).toBe(true);
    expect(enregistreur.etat).toBe('enregistre');
    expect(ecrire).toHaveBeenCalledTimes(1);
    expect(ecrire.mock.calls[0]![0]).toEqual([note('n', '2')]);
  });

  it("garde les modifications après un échec, puis les écrit sans écraser les plus récentes", async () => {
    const recu: Operation[][] = [];
    let enPanne = true;
    const enregistreur = new Enregistreur(
      async (operations) => {
        if (enPanne) throw new Error('disque plein');
        recu.push(operations);
      },
      1000,
      1000,
    );
    enregistreur.programmer(note('a', '1'), note('b', '1'));
    expect(await enregistreur.vider()).toBe(false);
    expect(enregistreur.etat).toBe('probleme');
    expect(enregistreur.aDesModificationsEnAttente).toBe(true);
    enregistreur.programmer(note('a', '2'));
    expect(enregistreur.etat).toBe('probleme');
    enPanne = false;
    expect(await enregistreur.vider()).toBe(true);
    expect(recu).toEqual([[note('a', '2'), note('b', '1')]]);
    expect(enregistreur.etat).toBe('enregistre');
  });

  it("écrit aussi ce qui arrive pendant un enregistrement, dans l'ordre", async () => {
    const recu: Operation[][] = [];
    const enregistreur = new Enregistreur(async (operations) => {
      if (recu.length === 0) enregistreur.programmer(note('n', '2'));
      await new Promise((r) => setTimeout(r, 5));
      recu.push(operations);
    }, 1000);
    enregistreur.programmer(note('n', '1'));
    const [x, y] = await Promise.all([enregistreur.vider(), enregistreur.vider()]);
    expect([x, y]).toEqual([true, true]);
    expect(recu).toEqual([[note('n', '1')], [note('n', '2')]]);
    expect(enregistreur.aDesModificationsEnAttente).toBe(false);
  });
});
