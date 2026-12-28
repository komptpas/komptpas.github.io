import { afterEach, describe, expect, it, vi } from 'vitest';
import { estSafari, facteurMolette, filtreFichier, toucheCommande } from '../src/interface/appareil';
import { raccourcisGeneraux } from '../src/interface/bureau/raccourcis';

const appareil = (platform: string, vendor = '') => vi.stubGlobal('navigator', { platform, vendor, userAgent: '' });
afterEach(() => vi.unstubAllGlobals());

describe('Mac et Windows', () => {
  it("utilise Cmd sur Mac et Ctrl sur Windows, jamais l'inverse", () => {
    const cmd = { ctrlKey: false, metaKey: true };
    const ctrl = { ctrlKey: true, metaKey: false };
    appareil('MacIntel');
    expect([toucheCommande(cmd), toucheCommande(ctrl)]).toEqual([true, false]);
    appareil('Win32');
    expect([toucheCommande(cmd), toucheCommande(ctrl)]).toEqual([false, true]);
  });
  it('laisse choisir les fichiers du site sur Mac et iPad', () => {
    appareil('MacIntel');
    expect(filtreFichier('.komptpas')).toBeUndefined();
    appareil('Win32');
    expect(filtreFichier('.komptpas')).toBe('.komptpas');
  });
  it('reconnaît Safari, mais pas Chrome sur Mac', () => {
    appareil('MacIntel', 'Apple Computer, Inc.');
    expect(estSafari()).toBe(true);
    appareil('MacIntel', 'Google Inc.');
    expect(estSafari()).toBe(false);
  });
  it("n'annonce aucune touche absente d'un Mac", () => {
    const touches = raccourcisGeneraux(true).map(([t]) => t).join(' ');
    expect(touches).not.toMatch(/Ctrl|Suppr|Alt |Page/);
  });
  it("zoome doucement au pavé tactile et d'un cran à la molette", () => {
    expect(facteurMolette(-100, 0)).toBeCloseTo(1.1, 2);
    expect(facteurMolette(-3, 1)).toBeCloseTo(1.1, 2);
    expect(facteurMolette(-1, 0)).toBeLessThan(1.01);
    expect(facteurMolette(1, 0)).toBeLessThan(1);
  });
});
