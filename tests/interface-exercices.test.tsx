// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { appliquerOperations, lister, type Operation } from '../src/donnees/depot';
import type { Tentative } from '../src/donnees/modeles';
import { creerProfil } from '../src/donnees/profils';
import { App } from '../src/interface/App';
import type { Question } from '../src/metier/exercices/types';
import { ecrireMontant } from '../src/metier/montants';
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
let profilId = '';
beforeEach(async () => {
  await navigateurVierge();
  sessionStorage.clear();
  profilId = (await creerProfil('Camille')).id;
});
afterEach(cleanup);

const bouton = (name: string | RegExp) => screen.findByRole('button', { name });
const clic = async (name: string | RegExp) => fireEvent.click(await bouton(name));
const essais = () => lister<Tentative>('tentatives', profilId);
const ecrire = (etiquette: string, value: string) => fireEvent.change(screen.getByLabelText(etiquette), { target: { value } });
const juste = (q: Question) => (typeof q.attendu === 'number' ? ecrireMontant(q.attendu) : q.attendu[0]!);

/** Génère « Retrouver le capital » et ouvre le bureau dans le mode choisi. */
async function demarrer(mode: RegExp) {
  location.hash = '#/exercices';
  render(<App />);
  await clic('Générer un exercice : Retrouver le capital');
  fireEvent.click(await screen.findByRole('radio', { name: mode }));
  await clic('Commencer');
  await screen.findByRole('main', { name: 'Feuilles de travail' });
  const essai = (await essais()).find((t) => !t.termineeLe)!;
  return { essai, questions: essai.exercice.resolution.questions };
}

describe('exercices', () => {
  it('fait un exercice en pratique autonome, puis corrige son erreur', async () => {
    const { questions } = await demarrer(/Pratique autonome/);
    expect(screen.queryByRole('navigation', { name: 'Navigation principale' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vérifier et aide' })).toBeNull();
    for (const q of questions) ecrire(q.intitule, q.id === 'capital' ? '12' : juste(q));
    await clic('Aide');
    await clic('Je suis bloqué');
    expect(screen.queryByText(/À revoir/)).toBeNull();
    await clic("Valider l'exercice");
    fireEvent.click((await screen.findAllByRole('button', { name: "Valider l'exercice" })).at(-1)!);
    await screen.findByRole('heading', { level: 1, name: 'Correction' });
    // Hors examen : ni note, ni pourcentage.
    expect(document.body.textContent).not.toMatch(/\/20|\d ?%/);
    expect(screen.getByRole('heading', { level: 3, name: 'Capital' })).toBeTruthy();
    expect(screen.queryByText('Réponse attendue')).toBeNull();
    await clic('Voir un indice');
    await screen.findByText('Indice :');

    await clic('Corriger mon travail');
    await screen.findByRole('main', { name: 'Feuilles de travail' });
    ecrire('Capital', juste(questions.find((q) => q.id === 'capital')!));
    await clic("Valider l'exercice");
    fireEvent.click((await screen.findAllByRole('button', { name: "Valider l'exercice" })).at(-1)!);
    await screen.findByText('Ton travail est entièrement juste.');
    location.hash = '#/erreurs?etat=corrigees';
    await screen.findByRole('link', { name: 'Corrigées (1)' });
    expect(await screen.findByText(/Corrigée le/)).toBeTruthy();
  });

  it('montre dans Mes erreurs l’exercice corrigé en entier, pas seulement la question ratée', async () => {
    const { questions } = await demarrer(/Pratique autonome/);
    for (const q of questions) ecrire(q.intitule, q.id === 'capital' ? '12' : juste(q));
    await clic("Valider l'exercice");
    fireEvent.click((await screen.findAllByRole('button', { name: "Valider l'exercice" })).at(-1)!);
    await screen.findByRole('heading', { level: 1, name: 'Correction' });
    location.hash = '#/erreurs';
    await screen.findByRole('heading', { level: 1, name: 'Mes erreurs' });
    await clic('Voir directement la solution');
    const entier = await screen.findByRole('region', { name: 'Exercice corrigé en entier' });
    for (const q of questions) expect((within(entier).getByLabelText(q.intitule) as HTMLInputElement).value).toBe(juste(q));
    await screen.findByText(/Tu as vu la solution/);
    await clic("Masquer l'exercice corrigé");
    expect(screen.queryByRole('region', { name: 'Exercice corrigé en entier' })).toBeNull();
    await clic("Voir l'exercice corrigé en entier");
    await screen.findByRole('region', { name: 'Exercice corrigé en entier' });
  });

  it('reprend exactement le travail et permet d’annuler', async () => {
    const { essai } = await demarrer(/Mode apprentissage/);
    ecrire('Capital', '4200');
    fireEvent.blur(screen.getByLabelText('Capital'));
    expect((screen.getByLabelText('Capital') as HTMLInputElement).value).toMatch(/4.200,00/);
    cleanup();
    await waitFor(async () => expect((await essais())[0]!.modifieeLe).not.toBe(essai.modifieeLe));
    location.hash = `#/bureau/${essai.id}`;
    render(<App />);
    expect(((await screen.findByLabelText('Capital')) as HTMLInputElement).value).toMatch(/4.200,00/);
    ecrire('Capital', '99');
    await clic('Annuler');
    expect((screen.getByLabelText('Capital') as HTMLInputElement).value).toMatch(/4.200,00/);
    await clic('Rétablir');
    expect((screen.getByLabelText('Capital') as HTMLInputElement).value).toBe('99');
  });

  it('signale les erreurs à la demande en mode apprentissage et note l’aide utilisée', async () => {
    await demarrer(/Mode apprentissage/);
    await clic('Vérifier et aide');
    await clic('Vérifier maintenant');
    await screen.findByText(/rien à vérifier/);
    ecrire("Total de l'actif", '12');
    await clic('Vérifier maintenant');
    await screen.findByText('À revoir');
    await clic('Voir un indice');
    await waitFor(async () => expect((await essais())[0]!.aides.map((a) => a.type)).toEqual(['indice']));
  });

  it('ajoute des éléments, puis demande confirmation avant d’effacer du travail', async () => {
    await demarrer(/Mode apprentissage/);
    await clic('Outils');
    await clic('Compte en T');
    const nom = await screen.findByLabelText('Nom du compte');
    fireEvent.focus(nom);
    fireEvent.change(nom, { target: { value: 'Banque' } });
    await clic('Tracer la clôture');
    // La clôture trace des lignes, sans rien calculer.
    expect((screen.getByLabelText('Total du débit') as HTMLInputElement).value).toBe('');
    await clic('Supprimer');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Supprimer' })).at(-1)!);
    await waitFor(() => expect(screen.queryByLabelText('Nom du compte')).toBeNull());
    await clic('Annuler');
    expect((screen.getByLabelText('Nom du compte') as HTMLInputElement).value).toBe('Banque');
  });

  it('ne donne aucune aide en examen, puis affiche la note', async () => {
    const { questions } = await demarrer(/Mode examen/);
    expect(screen.queryByRole('button', { name: /ide$/ })).toBeNull();
    expect(screen.getByRole('timer').textContent).toContain('min');
    for (const q of questions) ecrire(q.intitule, juste(q));
    await clic("Terminer l'examen");
    fireEvent.click((await screen.findAllByRole('button', { name: "Terminer l'examen" })).at(-1)!);
    expect((await screen.findByText('20/20')).parentElement!.textContent).toContain('100 %');
  });

  it('remet un examen dont le temps est écoulé dès sa réouverture', async () => {
    const { essai } = await demarrer(/Mode examen/);
    cleanup();
    await new Promise((r) => setTimeout(r, 50));
    const [actuel] = await essais();
    await appliquerOperations(profilId, [{ type: 'mettre', magasin: 'tentatives', valeur: { ...actuel, echeance: new Date(Date.now() - 1000).toISOString() } } as Operation]);
    location.hash = `#/bureau/${essai.id}`;
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Correction' });
    expect(screen.getByText('0/20')).toBeTruthy();
  });

  it('affiche tous les onglets et enregistre un avis dans la progression', async () => {
    location.hash = '#/exercices?vue=combine';
    render(<App />);
    await clic('Me suggérer une combinaison');
    await clic("Créer l'exercice combiné");
    expect((await screen.findByText(/Combinaison générée par KOMPT'PAS/)).textContent).toContain('Application');
    await clic('Ajouter : favoris');
    await bouton('Retirer : favoris');
    location.hash = '#/favoris';
    await bouton(/Retirer de la liste Favoris/);
    location.hash = '#/progression';
    fireEvent.change(await screen.findByLabelText("Mon avis sur : Le patrimoine et l'égalité fondamentale"), { target: { value: 'acquise' } });
    await waitFor(async () => expect(await lister('autoevaluations', profilId)).toMatchObject([{ id: 'bilan-patrimoine', etat: 'acquise' }]));
  });
});
