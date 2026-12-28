// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lire, lister } from '../src/donnees/depot';
import type { ModelesJournal, Note, Preferences, Tentative } from '../src/donnees/modeles';
import { creerProfil } from '../src/donnees/profils';
import { App } from '../src/interface/App';
import type { TravailBureau } from '../src/metier/bureau/types';
import { navigateurVierge } from './outils';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
  window.scrollTo = () => {};
});
let profilId = '';
beforeEach(async () => {
  await navigateurVierge();
  sessionStorage.clear();
  profilId = (await creerProfil('Camille')).id;
});
afterEach(cleanup);

const clic = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const touche = (key: string, options = {}) => fireEvent.keyDown(document.body, { key, ...options });
const travaux = () => lister<TravailBureau>('travaux', profilId);

async function feuillesLibres() {
  location.hash = '#/notes';
  render(<App />);
  await clic('Nouvelles feuilles libres');
  await screen.findByRole('main', { name: 'Feuilles de travail' });
}
async function outil(nom: string | RegExp) {
  if (!screen.queryByRole('complementary', { name: 'Outils' })) await clic('Outils');
  fireEvent.click(within(await screen.findByRole('complementary', { name: 'Outils' })).getByRole('button', { name: nom }));
}

describe('bureau complet', () => {
  it('ouvre des feuilles libres, les enregistre, les reprend, puis les supprime', async () => {
    await feuillesLibres();
    expect(screen.queryByRole('button', { name: /Énoncé|Valider|Aide/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Titre des feuilles'), { target: { value: 'Mes essais' } });
    await outil('Zone de texte');
    fireEvent.change(await screen.findByLabelText(/texte/i, { selector: 'textarea' }), { target: { value: 'Idée' } });
    await waitFor(async () => expect((await travaux())[0]!.contenu.elements).toMatchObject([{ type: 'texte', texte: 'Idée' }]));
    const adresse = location.hash;
    cleanup();
    location.hash = '#/';
    render(<App />);
    fireEvent.click(await waitFor(() => screen.getAllByRole('link').find((l) => l.getAttribute('href') === adresse) ?? Promise.reject(new Error('Reprise absente'))));
    expect(await screen.findByDisplayValue('Idée')).toBeTruthy();
    location.hash = '#/notes';
    await clic('Supprimer : Mes essais');
    await clic('Supprimer les feuilles');
    await waitFor(async () => expect([await lister<Note>('notes', profilId), await travaux()]).toEqual([[], []]));
  });

  it('personnalise un journal, le garde comme modèle et le réutilise', async () => {
    await feuillesLibres();
    await outil('Livre-journal');
    fireEvent.change(await screen.findByLabelText('Ajouter une colonne'), { target: { value: 'libre' } });
    fireEvent.change(screen.getByLabelText('Titre de la colonne 7'), { target: { value: 'Pièce jointe' } });
    fireEvent.change(screen.getByLabelText('Pièce jointe, ligne 1'), { target: { value: 'F12' } });
    await clic('Retirer la colonne N° pièce');
    await clic('Augmenter la hauteur des lignes');
    fireEvent.change(screen.getByLabelText('Nom du modèle'), { target: { value: 'Journal du cours' } });
    await clic('Garder ce modèle');
    await outil(/^Journal du cours/);
    await waitFor(() => expect(screen.getAllByRole('columnheader', { name: 'Pièce jointe' })).toHaveLength(2));
    expect(screen.getAllByDisplayValue('F12')).toHaveLength(1);
    await waitFor(async () => expect((await lire<ModelesJournal>('parametres', profilId, 'modelesJournal'))?.modeles).toMatchObject([{ nom: 'Journal du cours', hauteurLigne: 30 }]));
  });

  it('calcule, garde l’historique et ne place un résultat que sur demande', async () => {
    await feuillesLibres();
    touche('F2');
    const champ = await screen.findByLabelText('Calcul');
    fireEvent.change(champ, { target: { value: '1 000' } });
    await clic('Ajouter la TVA');
    expect((screen.getByLabelText('Calcul') as HTMLInputElement).value).toBe('1 210');
    expect((await travaux())[0]!.contenu.elements).toEqual([]);
    await clic('Placer le résultat sur la feuille');
    expect((await screen.findAllByDisplayValue('1 210')).map((e) => e.tagName).sort()).toEqual(['INPUT', 'TEXTAREA']);
    await clic('Fermer : Calculatrice');
    touche('k');
    expect(await screen.findByText('= 1 210')).toBeTruthy();
  });

  it('réagit aux raccourcis, sauf pendant la saisie', async () => {
    await feuillesLibres();
    touche('t');
    touche('t');
    const noms = await screen.findAllByLabelText('Nom du compte');
    expect(noms).toHaveLength(2);
    fireEvent.keyDown(noms[0]!, { key: 't' });
    expect(screen.getAllByLabelText('Nom du compte')).toHaveLength(2);
    touche('a', { ctrlKey: true });
    await screen.findByText('2 éléments');
    touche('c', { ctrlKey: true });
    touche('v', { ctrlKey: true });
    expect(screen.getAllByLabelText('Nom du compte')).toHaveLength(4);
    touche('Delete');
    expect(screen.getAllByLabelText('Nom du compte')).toHaveLength(2);
    touche('z', { ctrlKey: true });
    expect(screen.getAllByLabelText('Nom du compte')).toHaveLength(4);
    touche('?');
    await screen.findByRole('complementary', { name: 'Raccourcis clavier' });
  });

  it('respecte les préférences du bureau', async () => {
    location.hash = '#/parametres';
    render(<App />);
    fireEvent.change(await screen.findByLabelText('Papier des nouvelles feuilles'), { target: { value: 'quadrillee' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stylo' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Raccourcis à une seule lettre/ }));
    await waitFor(async () => expect(await lire<Preferences>('parametres', profilId, 'preferences')).toMatchObject({ raccourcisLettres: false }));
    cleanup();
    await feuillesLibres();
    expect((await travaux())[0]!.contenu.feuilles[0]!.papier).toBe('quadrillee');
    const rapide = screen.getByRole('toolbar', { name: 'Outils rapides' });
    expect(within(rapide).queryByRole('button', { name: /Stylo/ })).toBeNull();
    touche('t');
    expect(screen.queryByLabelText('Nom du compte')).toBeNull();
  });
});

describe('examens', () => {
  it('filtre la bibliothèque et passe un examen avec ses règles et ses documents', async () => {
    location.hash = '#/examens';
    render(<App />);
    await screen.findByRole('link', { name: 'Ouvrir : Interrogation : le bilan' });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'synthese' } });
    expect(screen.queryByRole('link', { name: 'Ouvrir : Interrogation : le bilan' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /à partir des documents/ }));
    await screen.findByText(/Tu ne reçois aucune aide/);
    expect(screen.queryByRole('radio', { name: /apprentissage/ })).toBeNull();
    await clic("Commencer l'examen");
    await screen.findByRole('timer');
    expect(screen.queryByRole('button', { name: /Vérifier|^Aide$/ })).toBeNull();
    await clic('Ouvrir sur le bureau : Balance au 01/01/n');
    await clic('Ouvrir sur le bureau : Extrait de compte de janvier');
    await screen.findByRole('table', { name: /Balance/ });
    await clic('Page suivante');
    await clic('Fermer : Extrait de compte de janvier');
    await clic('Ouvrir sur le bureau : Extrait de compte de janvier');
    expect(await screen.findByText('Mouvements du mois (suite)')).toBeTruthy();
    const [essai] = await lister<Tentative>('tentatives', profilId);
    expect(essai).toMatchObject({ mode: 'examen', exerciceId: 'examen-synthese-2' });
  });

  it('retire le plan comptable et la calculatrice quand l’examen ne les permet pas', async () => {
    location.hash = '#/exercices/fiche/examen-bilan-1';
    render(<App />);
    await clic("Commencer l'examen");
    await screen.findByRole('timer');
    await clic('Outils');
    const panneau = await screen.findByRole('complementary', { name: 'Outils' });
    expect(within(panneau).queryByRole('button', { name: 'Plan comptable' })).toBeNull();
    expect(within(panneau).getByRole('button', { name: 'Calculatrice' })).toBeTruthy();
  });
});
