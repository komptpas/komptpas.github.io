// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Secours } from '../src/interface/Secours';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('remplace une page en panne par un message, puis repart sur une autre page', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const EnPanne = () => {
    throw new Error('fichier introuvable');
  };
  const { rerender } = render(
    <Secours page="/examens">
      <EnPanne />
    </Secours>,
  );
  expect(screen.getByRole('alert').textContent).toContain("Cette page ne s'affiche pas");
  expect(screen.getByRole('button', { name: 'Recharger la page' })).toBeTruthy();
  rerender(<Secours page="/">Accueil</Secours>);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('Accueil')).toBeTruthy();
});
