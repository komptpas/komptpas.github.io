import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { assembler } from '../src/contenu/catalogue';
import type { Bloc, Paquet } from '../src/contenu/types';
import { lirePaquet, validerPaquet } from '../src/contenu/validation';
import pcmn from '../src/contenus/pcmn.json';
import publie from '../src/contenus/komptpas-b1.json';
import { chargerCatalogue, documentDeSource, installerPaquet, listerPaquets, ouvrirFichierCours, retirerPaquet } from '../src/coordination/cours';
import {
  DocumentDejaImporte,
  importerDocument,
  lireContenuDocument,
  lireDocument,
  lireTexteDocument,
  listerDocuments,
  modifierDocument,
  supprimerDocument,
} from '../src/coordination/documents';
import { exerciceDuCours } from '../src/coordination/exercices';
import { corriger } from '../src/metier/correction/corriger';
import { travailDeReference } from '../src/metier/correction/reference';
import { proposerPlan, type LignePdf, type PagePdf } from '../src/documents/analyse';
import { lister } from '../src/donnees/depot';
import type { DocumentImporte } from '../src/donnees/modeles';
import { creerProfil } from '../src/donnees/profils';
import { ancetres, chercherComptes, classeDe, compteDeRattachement, type PlanComptable } from '../src/metier/planComptable';
import { navigateurVierge } from './outils';

const { comptes } = pcmn as PlanComptable;
const numeros = (recherche: string) => chercherComptes(comptes, recherche).map((compte) => compte.numero);
const base = validerPaquet(publie);
const copie = () => structuredClone(base) as Paquet;
const chapitresDe = (paquet: Paquet) => ({ matiere: paquet.matieres[0]! });

describe('plan comptable', () => {
  it('contient les huit classes, sans doublon ni compte isolé', () => {
    expect(new Set(comptes.map((c) => c.numero)).size).toBe(comptes.length);
    expect([...new Set(comptes.map(classeDe))].sort()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
    for (const compte of comptes) if (compte.numero.length > 1) expect(ancetres(comptes, compte).length).toBeGreaterThan(0);
    for (const n of comptes.flatMap((c) => c.notes ?? [])) expect(pcmn.notes).toHaveProperty(String(n));
  });
  it('cherche par numéro, par plage et par intitulé sans accents', () => {
    expect(numeros('400')).toEqual(['400']);
    expect(numeros('165')).toEqual(['164 à 165']);
    expect(numeros('fournisseurs')).toEqual(['1750', '440']);
    expect(numeros('TVA a payer')).toEqual(['451']);
    expect(numeros('zzz')).toEqual([]);
  });
  it('rattache une subdivision absente sans inventer de compte', () => {
    expect(compteDeRattachement(comptes, '40001')?.numero).toBe('400');
    expect(compteDeRattachement(comptes, '5500')?.numero).toBe('550 à 559');
    expect(compteDeRattachement(comptes, 'abc')).toBeUndefined();
  });
});

describe('contenus de cours', () => {
  it('refuse un bilan déséquilibré, un lien dangereux, un type inconnu et un identifiant en double', () => {
    const modifier = (action: (p: any) => void) => {
      const p = copie();
      action(p);
      return () => validerPaquet(p);
    };
    const erreur = /contient une erreur/;
    const exemple = (p: any) => p.matieres[0].chapitres[0].notions[3].blocs.find((b: Bloc) => b.type === 'exemple');
    expect(modifier((p) => (exemple(p).etapes[4].blocs[0].actif[0].lignes[0].montant += 0.01))).toThrow(erreur);
    expect(modifier((p) => (p.sources[0].url = 'javascript:alert(1)'))).toThrow(erreur);
    expect(modifier((p) => p.matieres[0].chapitres[0].notions[0].blocs.push({ type: 'html', texte: '<b>' }))).toThrow(erreur);
    expect(modifier((p) => p.matieres[0].chapitres[0].notions.push(p.matieres[0].chapitres[0].notions[0]))).toThrow(erreur);
    expect(modifier((p) => (p.versionFormat = 2))).toThrow(/version plus récente/);
    expect(() => lirePaquet('%PDF-1.4')).toThrow(/n'est pas un fichier de cours/);
  });
  it('réunit les chapitres de plusieurs fichiers sans doublon, dans l’ordre', () => {
    const seul = copie();
    seul.matieres.length = 1;
    seul.matieres[0]!.chapitres.length = 1;
    const prive = copie();
    prive.matieres.length = 1;
    prive.id = 'prive';
    const chapitre = prive.matieres[0]!.chapitres[0]!;
    prive.matieres[0]!.chapitres = [
      { ...chapitre, id: 'comptes', numero: 4, titre: 'Les comptes', notions: [] },
      { ...chapitre, titre: 'Autre titre', pages: { source: 'ar-29-avril-2019', debut: 13 } },
    ];
    const { matieres } = assembler([seul, prive]);
    expect(matieres).toHaveLength(1);
    expect(matieres[0]!.chapitres.map((c) => c.titre)).toEqual(['Le bilan', 'Les comptes']);
    expect(matieres[0]!.chapitres[0]!.notions).toHaveLength(base.matieres[0]!.chapitres[0]!.notions.length);
    expect(matieres[0]!.chapitres[0]!.pages?.debut).toBe(13);
    expect(seul.matieres[0]!.chapitres).toHaveLength(1);
  });

  // Dossier privé, hors du site : contrôlé s'il est présent sur cet ordinateur, jamais publié.
  const dossier = join(import.meta.dirname, '../../contenus-prives');
  it.skipIf(!existsSync(dossier))('contrôle les fichiers privés et leurs compétences', () => {
    const fichiers = readdirSync(dossier).filter((nom) => nom.endsWith('.kpcours'));
    expect(fichiers.length).toBeGreaterThan(0);
    for (const nom of fichiers) {
      const paquet = lirePaquet(readFileSync(join(dossier, nom), 'utf8'));
      const chapitres = assembler([base, paquet]).matieres.flatMap((m) => m.chapitres);
      const competences = new Set(chapitres.flatMap((c) => c.notions.flatMap((n) => n.competences.map((k) => k.id))));
      for (const exercice of chapitres.flatMap((c) => c.exercices)) {
        expect(exercice.corrige, exercice.id).toBeDefined();
        // Le corrigé structuré doit être accepté sans erreur par le correcteur.
        const structure = exerciceDuCours(exercice, chapitresDe(paquet).matiere, 'bilan')!;
        expect(corriger(structure, travailDeReference(structure)).erreurs, exercice.id).toEqual([]);
        for (const id of exercice.competences) expect(competences, exercice.id).toContain(id);
      }
    }
  });
});

const ligne = (texte: string, hauteur = 11): LignePdf => ({ texte, hauteur });
const corps = Array.from({ length: 12 }, () => ligne('Texte courant du cours, sans aucun titre particulier.'));

describe('découpage proposé', () => {
  it('repère les titres, ignore la table des matières, les énumérations et les citations', () => {
    const pages: PagePdf[] = [
      { lignes: [ligne('Chapitre 1 - INTRODUCTION 2', 14), ligne('Chapitre 2 - LE BILAN 5', 14), ligne('Chapitre 3 - LES COMPTES 9', 14)] },
      { lignes: [ligne('Chapitre 1 - INTRODUCTION', 20)] },
      { lignes: [ligne('1. Historique', 15), ...corps, ligne('1. Achat de marchandises'), ligne('Chapitre 2 explique ce point.')] },
      { lignes: [ligne('Chapitre 2 - LE BILAN', 20), ligne('1. Notions', 15), ...corps] },
      { lignes: [ligne('Chapitre 2 - LE BILAN', 20), ligne('2. Structure', 15), ...corps] },
    ];
    expect(proposerPlan(pages).map((e) => [e.page, e.niveau, e.titre])).toEqual([
      [2, 1, 'Chapitre 1 - INTRODUCTION'],
      [3, 2, '1. Historique'],
      [4, 1, 'Chapitre 2 - LE BILAN'],
      [4, 2, '1. Notions'],
      [5, 2, '2. Structure'],
    ]);
  });
});

describe('documents et fichiers d’un profil', () => {
  beforeEach(navigateurVierge);
  const pdf = (contenu = 'a', nom = 'Cours.pdf') => new File([`%PDF-1.7\n${contenu}`], nom);
  const analyser = async () => ({ pages: [{ lignes: [ligne('Chapitre 1 - BILAN', 20), ...corps] }, { lignes: [] }], illisibles: [] });
  const importer = (profilId: string, fichier = pdf(), lecteur: typeof analyser = analyser, signal = new AbortController().signal) =>
    importerDocument(profilId, fichier, { type: 'syllabus', niveau: 'B1' }, () => {}, signal, lecteur);

  it('importe, signale une analyse partielle, refuse un doublon et sépare les profils', async () => {
    const [a, b] = [await creerProfil('A'), await creerProfil('B')];
    const document = await importer(a.id);
    expect(document).toMatchObject({ nom: 'Cours', nbPages: 2, pagesSansTexte: [2], planVerifie: false });
    expect(document.plan).toHaveLength(1);
    expect(await (await lireContenuDocument(a.id, document.id))!.text()).toBe('%PDF-1.7\na');
    expect((await lireTexteDocument(a.id, document.id))[0]).toContain('Chapitre 1');
    await expect(importer(a.id, pdf('a', 'Copie.pdf'))).rejects.toThrow(DocumentDejaImporte);
    expect(await listerDocuments(b.id)).toEqual([]);
    await importer(b.id);
    await supprimerDocument(a.id, document.id);
    expect(await lister('fichiers', a.id)).toEqual([]);
    expect(await listerDocuments(b.id)).toHaveLength(1);
  });

  it('n’enregistre rien si le fichier n’est pas un PDF, si la lecture échoue ou si l’import est arrêté', async () => {
    const { id } = await creerProfil('A');
    await expect(importer(id, new File(['bonjour'], 'faux.pdf'))).rejects.toThrow("n'est pas un PDF");
    await expect(importer(id, pdf(), () => Promise.reject(new Error('illisible')))).rejects.toThrow('illisible');
    const arret = new AbortController();
    const lecture = async () => {
      arret.abort();
      return analyser();
    };
    await expect(importer(id, pdf(), lecture, arret.signal)).rejects.toThrow();
    expect([...(await lister('documents', id)), ...(await lister('fichiers', id))]).toEqual([]);
  });

  it('ne fait pas réapparaître un document supprimé et ne perd pas les modifications d’un autre onglet', async () => {
    const { id } = await creerProfil('A');
    const document = await importer(id);
    await Promise.all([modifierDocument(id, document.id, { planVerifie: true }), modifierDocument(id, document.id, { dernierePage: 2 })]);
    expect(await lireDocument(id, document.id)).toMatchObject({ planVerifie: true, dernierePage: 2 });
    await supprimerDocument(id, document.id);
    expect(await modifierDocument(id, document.id, { dernierePage: 1 })).toBeUndefined();
    expect(await listerDocuments(id)).toEqual([]);
  });

  it('installe, remplace et retire un fichier de cours', async () => {
    const { id } = await creerProfil('A');
    const paquet = { ...copie(), id: 'prive', titre: 'Privé', revision: 1 };
    const fichier = (p: Paquet) => new File([JSON.stringify(p)], 'x.kpcours');
    expect((await ouvrirFichierCours(id, fichier(paquet))).existant).toBeUndefined();
    await installerPaquet(id, paquet);
    const ouvert = await ouvrirFichierCours(id, fichier({ ...paquet, revision: 2 }));
    expect(ouvert.existant?.revision).toBe(1);
    await installerPaquet(id, ouvert.paquet);
    expect((await listerPaquets(id)).map((p) => p.paquet.revision)).toEqual([2]);
    await expect(ouvrirFichierCours(id, fichier(base))).rejects.toThrow('déjà fourni');
    await installerPaquet(id, { ...paquet, id: 'abime', titre: 'Abîmé', matieres: null } as never);
    expect((await chargerCatalogue(id)).illisibles).toEqual(['Abîmé']);
    await retirerPaquet(id, 'prive');
    expect(await listerPaquets(id)).toHaveLength(1);
  });

  it('relie un document à sa source, le choix de l’utilisateur étant prioritaire', () => {
    const source = { id: 's', type: 'syllabus' as const, titre: 'S', empreinte: 'e1' };
    const doc = (id: string, empreinte: string, sourceId?: string | null) => ({ id, empreinte, sourceId }) as DocumentImporte;
    expect(documentDeSource([doc('a', 'e1')], source)?.id).toBe('a');
    expect(documentDeSource([doc('a', 'e1'), doc('b', 'e2', 's')], source)?.id).toBe('b');
    expect(documentDeSource([doc('a', 'e1', null)], source)).toBeUndefined();
    expect(documentDeSource([doc('a', 'e2')], source)).toBeUndefined();
  });
});

describe('publication', () => {
  it('ne contient aucun document ni fichier privé', () => {
    const racine = join(import.meta.dirname, '..');
    const dossiers = ['src', 'public', 'dist', 'docs', 'tests'].filter((d) => existsSync(join(racine, d)));
    const fichiers = dossiers.flatMap((d) => readdirSync(join(racine, d), { recursive: true, encoding: 'utf8' }).map((f) => join(racine, d, f)));
    expect(fichiers.filter((f) => /\.(pdf|kpcours|komptpas|docx?)$/i.test(f))).toEqual([]);
    const privees = existsSync(join(racine, '../contenus-prives'))
      ? readdirSync(join(racine, '../contenus-prives')).flatMap((nom) => {
          const paquet = JSON.parse(readFileSync(join(racine, '../contenus-prives', nom), 'utf8')) as Paquet;
          return [paquet.id, ...paquet.matieres.flatMap((m) => m.chapitres.flatMap((c) => c.exercices.map((e) => e.id)))];
        })
      : [];
    const textes = fichiers.filter((f) => /\.(ts|tsx|json|js|mjs|html|css|md)$/.test(f)).map((f) => readFileSync(f, 'utf8'));
    expect(privees.filter((marque) => textes.some((texte) => texte.includes(marque)))).toEqual([]);
  });
});
