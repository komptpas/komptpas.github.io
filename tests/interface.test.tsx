// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { transaction } from '../src/donnees/base';
import { lister } from '../src/donnees/depot';
import type { Note } from '../src/donnees/modeles';
import { creerProfil, listerProfils } from '../src/donnees/profils';
import { App } from '../src/interface/App';
import { MENU } from '../src/interface/navigation';
import { navigateurVierge } from './outils';

beforeAll(() => {
  // jsdom n'affiche pas les fenêtres modales : on reproduit seulement leur ouverture.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  window.scrollTo = () => {};
});
beforeEach(async () => {
  await navigateurVierge();
  sessionStorage.clear();
  location.hash = '';
});
afterEach(cleanup);

const bouton = (name: string | RegExp) => screen.findByRole('button', { name });

describe('parcours', () => {
  it('crée le premier profil, puis affiche l’accueil et les dix entrées du menu', async () => {
    render(<App />);
    fireEvent.click(await bouton('Créer mon profil'));
    expect(await screen.findByText('Indique un prénom ou un nom.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Comment t'appelles-tu ?"), { target: { value: 'Camille' } });
    fireEvent.click(await bouton('Créer mon profil'));
    await screen.findByRole('heading', { name: 'Bonjour Camille,' });
    const menu = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(menu).getAllByRole('link')).toHaveLength(10);
    for (const { titre } of MENU.slice(1)) {
      fireEvent.click(within(menu).getByRole('link', { name: titre }));
      await screen.findByRole('heading', { level: 1, name: titre });
    }
  });

  it('écrit une note, la propose à la reprise, puis la supprime après confirmation', async () => {
    const profil = await creerProfil('Camille');
    const { unmount } = render(<App />);
    await screen.findByRole('heading', { name: 'Bonjour Camille,' });
    fireEvent.click(screen.getByRole('link', { name: 'Notes et brouillons' }));
    fireEvent.click(await bouton('Nouvelle note'));
    fireEvent.change(await screen.findByLabelText('Titre de la note'), { target: { value: 'Amortissements' } });
    fireEvent.change(screen.getByLabelText('Texte de la note'), { target: { value: 'Linéaire' } });
    await waitFor(async () =>
      expect(await lister<Note>('notes', profil.id)).toMatchObject([{ titre: 'Amortissements', texte: 'Linéaire' }]),
    );
    unmount();
    location.hash = '';
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Reprendre' }));
    expect(((await screen.findByLabelText('Texte de la note')) as HTMLTextAreaElement).value).toBe('Linéaire');

    fireEvent.click(await bouton('Supprimer cette note'));
    fireEvent.click(await bouton('Annuler'));
    expect(await lister('notes', profil.id)).toHaveLength(1);
    fireEvent.click(await bouton('Supprimer cette note'));
    fireEvent.click(await bouton('Supprimer la note'));
    await screen.findByText("Tu n'as pas encore de note ni de feuille libre.");
    expect(await lister('notes', profil.id)).toHaveLength(0);
  });

  it('change de profil sans mélanger les données ni les réglages', async () => {
    const [a, b] = [await creerProfil('Alix'), await creerProfil('Billie')];
    await transaction(['notes'], 'readwrite', (tx) => {
      for (const [profil, titre] of [[a, 'Note Alix'], [b, 'Note Billie']] as const) {
        tx.objectStore('notes').put({ profilId: profil.id, id: 'n', titre, texte: '', creeLe: '', modifieLe: '2027-01-01T00:00:00Z' });
      }
    });
    location.hash = '#/parametres';
    render(<App />);
    fireEvent.click(await screen.findByLabelText('Très grande'));
    expect(document.documentElement.dataset.taille).toBe('tresGrande');
    fireEvent.click(await bouton(/Ouvrir le profil Billie/));
    await screen.findByRole('heading', { name: 'Bonjour Billie,' });
    expect(document.documentElement.dataset.taille).toBe('normale');
    fireEvent.click(screen.getByRole('link', { name: 'Notes et brouillons' }));
    await screen.findByText('Note Billie');
    expect(screen.queryByText('Note Alix')).toBeNull();
  });

  it('supprime le profil ouvert après confirmation et passe au suivant', async () => {
    await creerProfil('Alix');
    await creerProfil('Billie');
    location.hash = '#/parametres';
    render(<App />);
    fireEvent.click(await bouton('Supprimer Alix'));
    expect(await listerProfils()).toHaveLength(2);
    fireEvent.click(await bouton('Supprimer le profil'));
    await waitFor(() => expect(screen.getByText('Profil ouvert').parentElement?.textContent).toContain('Billie'));
    expect((await listerProfils()).map((p) => p.nom)).toEqual(['Billie']);
  });

  it('affiche seulement les données réelles sur l’accueil', async () => {
    const profil = await creerProfil('Alix');
    await transaction(['tentatives', 'erreurs', 'autoevaluations'], 'readwrite', (tx) => {
      for (const n of [1, 2, 3, 4]) {
        tx.objectStore('tentatives').put({ profilId: profil.id, id: `t${n}`, titre: `Exercice ${n}`, termineeLe: `2027-01-0${n}T10:00:00Z` });
      }
      tx.objectStore('erreurs').put({ profilId: profil.id, id: 'e1', etat: 'aCorriger' });
      tx.objectStore('erreurs').put({ profilId: profil.id, id: 'e2', etat: 'corrigee' });
      tx.objectStore('autoevaluations').put({ profilId: profil.id, id: 'n1', etat: 'acquise' });
    });
    render(<App />);
    await screen.findByText('Exercice 4');
    expect(screen.queryByText('Exercice 1')).toBeNull();
    expect(screen.getByRole('link', { name: '1 erreur à corriger' })).toBeTruthy();
    expect(screen.getByText('Acquises selon moi').nextSibling?.textContent).toBe('1');
    fireEvent.click(await bouton('Masquer cette section'));
    expect(screen.queryByText('Acquises selon moi')).toBeNull();
  });
});
