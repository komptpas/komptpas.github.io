// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Paquet } from '../src/contenu/types';
import publie from '../src/contenus/komptpas-b1.json';
import { lire } from '../src/donnees/depot';
import type { Activite } from '../src/donnees/modeles';
import { creerProfil } from '../src/donnees/profils';
import { App } from '../src/interface/App';
import { navigateurVierge } from './outils';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  Element.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
});
beforeEach(async () => {
  await navigateurVierge();
  sessionStorage.clear();
});
afterEach(cleanup);

async function ouvrir(chemin: string) {
  const profil = await creerProfil('Camille');
  location.hash = `#${chemin}`;
  render(<App />);
  return profil;
}

function paquetPrive(): Paquet {
  const matiere = structuredClone(publie.matieres[0]) as unknown as Paquet['matieres'][number];
  delete matiere.examens;
  matiere.chapitres.length = 1;
  const chapitre = matiere.chapitres[0]!;
  chapitre.notions = [];
  chapitre.exercices = [
    {
      id: 'essai-1',
      numero: '1',
      titre: 'Capital',
      origine: 'syllabus',
      pages: { source: 'cours-essai', debut: 3 },
      competences: [],
      enonce: [{ type: 'texte', texte: 'Calculez le capital <b>ici</b>.' }],
      corrige: { auteur: 'komptpas', blocs: [{ type: 'texte', texte: '**85 500** €' }] },
    },
  ];
  return {
    format: 'komptpas-cours',
    versionFormat: 1,
    id: 'essai',
    revision: 3,
    titre: 'Cours privé',
    sources: [{ id: 'cours-essai', type: 'syllabus', titre: 'Syllabus essai' }],
    comptes: [{ numero: '4000', intitule: 'Clients belges' }],
    matieres: [matiere],
  };
}

describe('cours', () => {
  it('ouvre un chapitre, révèle l’exemple étape par étape et mémorise la lecture', async () => {
    const profil = await ouvrir('/cours');
    fireEvent.click(await screen.findByRole('link', { name: /Le bilan/ }));
    await screen.findByRole('heading', { level: 1, name: '2. Le bilan' });
    expect(screen.queryByRole('heading', { name: /Étape 1/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir la première étape' }));
    expect(screen.getByRole('heading', { name: /Étape 1/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Étape 2/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tout afficher' }));
    expect(screen.getByRole('row', { name: /Total de l'actif/ }).textContent).toMatch(/54.000,00/);
    await waitFor(async () =>
      expect(await lire<Activite>('parametres', profil.id, 'activite')).toMatchObject({ type: 'cours', titre: 'Chapitre 2 : Le bilan' }),
    );
  });

  it('importe un fichier de cours, ajoute ses exercices et ses comptes, puis le retire', async () => {
    await ouvrir('/cours/documents');
    fireEvent.click(await screen.findByRole('button', { name: 'Importer un fichier de cours' }));
    const champ = screen.getByLabelText('Fichier de cours (.kpcours)');
    fireEvent.change(champ, { target: { files: [new File(['{}'], 'x.kpcours')] } });
    expect((await screen.findByRole('alert')).textContent).toContain("n'est pas un fichier de cours");
    fireEvent.change(champ, { target: { files: [new File([JSON.stringify(paquetPrive())], 'x.kpcours')] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter à mes cours' }));
    await screen.findByText('« Cours privé » est disponible dans Mes cours.');

    location.hash = '#/cours/comptabilite-generale-b1/bilan';
    const exercice = (await screen.findByRole('heading', { name: '1 Capital' })).parentElement!;
    // Le texte importé reste du texte : aucune balise n'est interprétée.
    expect(within(exercice).getByText('Calculez le capital <b>ici</b>.')).toBeTruthy();
    expect(exercice.textContent).toContain('page 3 de « Syllabus essai »');

    location.hash = '#/plan-comptable';
    fireEvent.change(await screen.findByLabelText('Rechercher un numéro ou un intitulé'), { target: { value: '4000' } });
    await screen.findByText('Clients belges');
    expect(screen.getByText(/ne figure pas dans le plan minimum/).textContent).toContain('400 Clients');

    location.hash = '#/cours/documents';
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer Cours privé' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le fichier' }));
    await screen.findByText('« Cours privé » a été retiré.');
  });

  it('refuse un faux PDF avec un message clair', async () => {
    await ouvrir('/cours/documents');
    fireEvent.click(await screen.findByRole('button', { name: 'Importer un PDF' }));
    fireEvent.click(screen.getByRole('button', { name: 'Importer' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Choisis un fichier PDF');
    fireEvent.change(screen.getByLabelText('Fichier PDF'), { target: { files: [new File(['texte'], 'faux.pdf')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Importer' }));
    await screen.findByText("Ce fichier n'est pas un PDF.");
  });
});
