import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fermerBase } from '../src/donnees/base';
import { appliquerOperations } from '../src/donnees/depot';
import { listerProfils, nettoyerIncomplets, supprimerProfil } from '../src/donnees/profils';
import { empreinte } from '../src/sauvegarde/chiffrement';
import { creerSauvegarde, nomFichierSauvegarde, photographier } from '../src/sauvegarde/export';
import { concatener, ecrirePrelude, lirePrelude, type Entete } from '../src/sauvegarde/format';
import { migrer } from '../src/sauvegarde/migrations';
import { appliquerRestauration, basculer, comparerAuProfil, ecrirePreparation, ouvrirSauvegarde, preparerRestauration } from '../src/sauvegarde/restauration';
import { comparerVersions, VERSION_APPLICATION } from '../src/version';
import { documentFactice, navigateurVierge, profilComplet } from './outils';

const MOT_DE_PASSE = 'phrase de test été';

beforeEach(navigateurVierge);
afterEach(() => vi.restoreAllMocks());

async function etatComplet(profilId: string) {
  const { enregistrements, fichiers } = await photographier(profilId);
  return {
    enregistrements,
    fichiers: await Promise.all(
      fichiers.map(async (f) => [f.id, f.type, f.contenu.size, [...(await empreinte(new Uint8Array(await f.contenu.arrayBuffer())))]]),
    ),
  };
}

async function octets(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

/** Remplace l'en-tête en recalculant son empreinte, comme le ferait une autre version du site. */
async function avecEntete(fichier: Blob, modification: Partial<Entete>) {
  const prelude = await lirePrelude(fichier);
  const { morceaux } = await ecrirePrelude({ ...prelude.entete, ...modification });
  return new Blob([concatener(morceaux), fichier.slice(prelude.debutBlocs)]);
}

async function restaurer(fichier: Blob, motDePasse?: string, nom = 'Restauré') {
  const prete = await preparerRestauration(await ouvrirSauvegarde(fichier), motDePasse);
  return appliquerRestauration(prete, { mode: 'nouveau', nom });
}

describe.each([
  ['non chiffrée', undefined],
  ['chiffrée', MOT_DE_PASSE],
])('sauvegarde %s', (_titre, motDePasse) => {
  it('se restaure à l’identique dans le même navigateur, à côté du profil existant', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const copie = await restaurer(await creerSauvegarde(profil.id, motDePasse), motDePasse);
    expect(await etatComplet(copie.id)).toEqual(avant);
    expect(await etatComplet(profil.id)).toEqual(avant);
    expect((await listerProfils()).map((p) => p.nom).sort()).toEqual(['Restauré', 'Élève Test'].sort());
  });

  it('se restaure à l’identique dans un navigateur vierge', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const fichier = await creerSauvegarde(profil.id, motDePasse);
    await navigateurVierge();
    expect(await listerProfils()).toEqual([]);
    const copie = await restaurer(fichier, motDePasse);
    expect(await etatComplet(copie.id)).toEqual(avant);
  });

  it('détecte un fichier tronqué, altéré ou allongé, sans rien modifier', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const bon = await octets(await creerSauvegarde(profil.id, motDePasse));
    const altere = (position: number) => {
      const copie = bon.slice();
      copie[position]! ^= 1;
      return copie;
    };
    const mauvais = [
      new Uint8Array(0),
      bon.slice(0, 10),
      bon.slice(0, 200),
      bon.slice(0, bon.length / 2),
      bon.slice(0, bon.length - 1),
      concatener([bon, Uint8Array.of(0)]),
      ...[0, 9, 40, 600, Math.floor(bon.length / 2), bon.length - 1, bon.length - 34].map(altere),
      new TextEncoder().encode('%PDF-1.7 ceci est un autre fichier'),
    ];
    for (const [index, contenu] of mauvais.entries()) {
      await expect(ouvrirSauvegarde(new Blob([contenu])), `cas ${index}`).rejects.toMatchObject({ code: 'integrite' });
    }
    expect(await etatComplet(profil.id)).toEqual(avant);
    expect(await listerProfils()).toHaveLength(1);
  });

  it('refuse une version plus récente avant toute demande de mot de passe', async () => {
    const { profil } = await profilComplet();
    const fichier = await creerSauvegarde(profil.id, motDePasse);
    for (const plusRecent of [{ versionApplication: '99.0.0' }, { versionFormat: 2 }, { versionDonnees: 2 }]) {
      await expect(ouvrirSauvegarde(await avecEntete(fichier, plusRecent))).rejects.toMatchObject({
        code: 'versionRecente',
      });
    }
    // Structure des blocs inconnue de cette version : le message reste celui de la version.
    const futur = new Blob([await avecEntete(fichier, { versionFormat: 3 }).then((f) => f.slice(0, 700)), 'inconnu']);
    await expect(ouvrirSauvegarde(futur)).rejects.toMatchObject({ code: 'versionRecente' });
    expect(await listerProfils()).toHaveLength(1);
  });
});

describe('deux avancées différentes', () => {
  const essai = (id: string, modifieeLe: string) => ({ type: 'mettre' as const, magasin: 'tentatives' as const, valeur: { id, modifieeLe } as { id: string } });

  it('signale le travail qui serait perdu, et garde les deux avancées dans deux profils', async () => {
    const { profil } = await profilComplet('Ordinateur A');
    await appliquerOperations(profil.id, [essai('commun', '2026-12-01')]);
    const fichier = await creerSauvegarde(profil.id);
    const prete = await preparerRestauration(await ouvrirSauvegarde(fichier));
    expect(await comparerAuProfil(prete, profil.id)).toEqual({ absents: 0, plusRecents: 0, documentsAbsents: 0 });
    // Le travail continue de l'autre côté, après la sauvegarde.
    await appliquerOperations(profil.id, [essai('commun', '2026-12-05'), essai('nouveau', '2026-12-06')]);
    expect(await comparerAuProfil(prete, profil.id)).toEqual({ absents: 1, plusRecents: 1, documentsAbsents: 0 });
    const avant = await etatComplet(profil.id);
    const copie = await appliquerRestauration(prete, { mode: 'nouveau', nom: 'Ordinateur B' });
    expect(await etatComplet(profil.id)).toEqual(avant);
    expect((await etatComplet(copie.id)).enregistrements.some((e) => e.valeur.id === 'nouveau')).toBe(false);
    expect(await listerProfils()).toHaveLength(2);
  });
});

describe('chiffrement', () => {
  it('refuse un mauvais mot de passe sans rien modifier', async () => {
    const { profil } = await profilComplet();
    const sauvegarde = await ouvrirSauvegarde(await creerSauvegarde(profil.id, MOT_DE_PASSE));
    expect(sauvegarde.chiffree).toBe(true);
    for (const essai of ['mauvais', '', undefined]) {
      await expect(preparerRestauration(sauvegarde, essai)).rejects.toMatchObject({ code: 'authentification' });
    }
    expect(await listerProfils()).toHaveLength(1);
  });

  it('refuse un fichier modifié volontairement dont les empreintes ont été recalculées', async () => {
    const { profil } = await profilComplet();
    // L'en-tête est lié au chiffrement : le modifier invalide l'authentification...
    const fichier = await creerSauvegarde(profil.id, MOT_DE_PASSE);
    const modifie = await avecEntete(fichier, { versionApplication: '0.0.1' });
    // ...et l'empreinte globale, qui couvre l'en-tête, signale déjà l'incohérence.
    await expect(ouvrirSauvegarde(modifie)).rejects.toMatchObject({ code: 'integrite' });
    const prelude = await lirePrelude(modifie);
    const original = await ouvrirSauvegarde(fichier);
    const ecart = prelude.debutBlocs - original.prelude.debutBlocs;
    const blocs = original.blocs.map(({ debut, fin }) => ({ debut: debut + ecart, fin: fin + ecart }));
    await expect(
      preparerRestauration({ fichier: modifie, prelude, blocs, chiffree: true }, MOT_DE_PASSE),
    ).rejects.toMatchObject({ code: 'authentification' });
  });

  it('ne laisse aucune donnée personnelle ni le mot de passe lisibles', async () => {
    const { profil } = await profilComplet('Prénom-Unique');
    const texte = Buffer.from(await octets(await creerSauvegarde(profil.id, MOT_DE_PASSE))).toString('latin1');
    for (const secret of ['Prénom-Unique', 'Unique', 'Donnée', '1 234,56', MOT_DE_PASSE, 'phrase de test']) {
      expect(texte).not.toContain(Buffer.from(secret).toString('latin1'));
    }
    expect(texte).toContain(VERSION_APPLICATION);
  });

  it('utilise un sel et un nonce différents à chaque export', async () => {
    const { profil } = await profilComplet();
    const [a, b] = await Promise.all([1, 2].map(async () => lirePrelude(await creerSauvegarde(profil.id, MOT_DE_PASSE))));
    expect(a!.entete.chiffrement!.sel).not.toBe(b!.entete.chiffrement!.sel);
    expect(a!.entete.chiffrement!.prefixeNonce).not.toBe(b!.entete.chiffrement!.prefixeNonce);
  });
});

describe('restauration', () => {
  it('remplace un profil existant et efface l’ancien seulement ensuite', async () => {
    const { profil } = await profilComplet();
    const attendu = await etatComplet(profil.id);
    const fichier = await creerSauvegarde(profil.id);
    await appliquerOperations(profil.id, [{ type: 'supprimer', magasin: 'notes', id: 'notes-1' }]);
    const prete = await preparerRestauration(await ouvrirSauvegarde(fichier));
    const remplacant = await appliquerRestauration(prete, { mode: 'remplacer', profilId: profil.id });
    expect((await listerProfils()).map((p) => p.id)).toEqual([remplacant.id]);
    expect(await etatComplet(remplacant.id)).toEqual(attendu);
    await expect(photographier(profil.id)).rejects.toThrow();
  });

  it('garde les données actuelles si le profil à remplacer a disparu ou si l’espace manque', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const prete = await preparerRestauration(await ouvrirSauvegarde(await creerSauvegarde(profil.id)));
    await expect(appliquerRestauration(prete, { mode: 'remplacer', profilId: 'absent' })).rejects.toMatchObject({
      code: 'ecriture',
    });
    vi.stubGlobal('navigator', { storage: { estimate: async () => ({ quota: 1000, usage: 900 }) } });
    await expect(appliquerRestauration(prete, { mode: 'nouveau', nom: 'X' })).rejects.toMatchObject({ code: 'espace' });
    vi.unstubAllGlobals();
    expect(await listerProfils()).toHaveLength(1);
    expect(await nettoyerIncomplets()).toBe(0);
    expect(await etatComplet(profil.id)).toEqual(avant);
  });

  it('résiste à une coupure avant la bascule : rien de visible, puis nettoyage', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const prete = await preparerRestauration(await ouvrirSauvegarde(await creerSauvegarde(profil.id)));
    await ecrirePreparation({ id: 'interrompu', nom: 'X', etat: 'preparation', creeLe: '' }, prete.contenu);
    await fermerBase();
    expect((await listerProfils()).map((p) => p.id)).toEqual([profil.id]);
    expect(await nettoyerIncomplets()).toBe(1);
    await expect(photographier('interrompu')).rejects.toThrow();
    expect(await etatComplet(profil.id)).toEqual(avant);
  });

  it('résiste à une coupure juste après la bascule : le nouveau profil est complet', async () => {
    const { profil } = await profilComplet();
    const avant = await etatComplet(profil.id);
    const prete = await preparerRestauration(await ouvrirSauvegarde(await creerSauvegarde(profil.id)));
    await ecrirePreparation({ id: 'nouveau', nom: 'X', etat: 'preparation', creeLe: '' }, prete.contenu);
    await basculer('nouveau', profil.id);
    await fermerBase();
    await nettoyerIncomplets();
    expect((await listerProfils()).map((p) => p.id)).toEqual(['nouveau']);
    expect(await etatComplet('nouveau')).toEqual(avant);
  });

  it('exporte une image cohérente même si le profil est ensuite supprimé', async () => {
    const { profil, pdf } = await profilComplet();
    const fichier = await creerSauvegarde(profil.id);
    await supprimerProfil(profil.id);
    const copie = await restaurer(fichier);
    const { fichiers } = await photographier(copie.id);
    expect(await octets(fichiers.find((f) => f.id === 'pdf-1')!.contenu)).toEqual(pdf);
  });

  it('restaure un document volumineux de 30 Mo', async () => {
    const { profil } = await profilComplet();
    const { transaction } = await import('../src/donnees/base');
    const gros = documentFactice(30 * 1024 * 1024, 3);
    await transaction(['fichiers'], 'readwrite', (tx) => {
      tx.objectStore('fichiers').put({ profilId: profil.id, id: 'gros', type: 'application/pdf', contenu: new Blob([gros]) });
    });
    const copie = await restaurer(await creerSauvegarde(profil.id, MOT_DE_PASSE), MOT_DE_PASSE);
    const { fichiers } = await photographier(copie.id);
    expect(await empreinte(await octets(fichiers.find((f) => f.id === 'gros')!.contenu))).toEqual(await empreinte(gros));
  });
});

describe('versions', () => {
  it('compare les versions numériquement', () => {
    expect(comparerVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(comparerVersions('1.0.0', '1.0.0')).toBe(0);
    expect(comparerVersions('0.1.0', '1.0.0')).toBeLessThan(0);
  });

  it('enchaîne les migrations et refuse une étape manquante', () => {
    const migrations = {
      1: (_m: string, v: { id: string }) => ({ ...v, a: 1 }),
      2: (_m: string, v: { id: string }) => ({ ...v, b: 2 }),
    };
    expect(migrer('notes', { id: 'n' }, 1, 3, migrations)).toEqual({ id: 'n', a: 1, b: 2 });
    expect(() => migrer('notes', { id: 'n' }, 1, 4, migrations)).toThrow();
  });

  it('nomme le fichier de façon lisible', () => {
    expect(nomFichierSauvegarde('Élodie D’Or', new Date(2027, 0, 5))).toBe('komptpas-elodie-d-or-2027-01-05.komptpas');
    expect(nomFichierSauvegarde('***', new Date(2027, 0, 5))).toBe('komptpas-profil-2027-01-05.komptpas');
  });
});
