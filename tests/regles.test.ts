import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { derniersTermines, rappelNecessaire, reporterRappel } from '../src/coordination/accueil';
import type { Tentative } from '../src/donnees/modeles';
import { MESSAGES } from '../src/sauvegarde/erreurs';
import { robustesse } from '../src/sauvegarde/motDePasse';
import { MENU } from '../src/interface/navigation';
import { taille } from '../src/interface/texte';

const racine = join(import.meta.dirname, '..');
const jetons = Object.fromEntries(
  [...readFileSync(join(racine, 'src/interface/styles/jetons.css'), 'utf8').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(
    ([, nom, couleur]) => [nom!, couleur!],
  ),
);

function luminance(couleur: string) {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(couleur.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

function contraste(a: string, b: string) {
  const [clair, fonce] = [luminance(jetons[a]!), luminance(jetons[b]!)].sort((x, y) => y - x) as [number, number];
  return (clair + 0.05) / (fonce + 0.05);
}

describe('contrastes accessibles', () => {
  const textes = ['encre', 'bordeaux', 'brun', 'taupe', 'vert', 'ambre'];
  const fonds = ['creme', 'ivoire', 'blanc-casse'];
  it.each(textes.flatMap((texte) => fonds.map((fond) => [texte, fond] as const)))('texte %s sur %s', (texte, fond) => {
    expect(contraste(texte, fond)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['bordeaux', 'bordeaux-fonce', 'bordeaux-clair'])('texte ivoire sur %s', (fond) => {
    expect(contraste('ivoire', fond)).toBeGreaterThanOrEqual(4.5);
  });
  it('bordure des champs', () => {
    for (const fond of ['ivoire', 'creme']) expect(contraste('bord-champ', fond)).toBeGreaterThanOrEqual(3);
  });
});

describe('textes', () => {
  it('reprend les messages imposés, au tutoiement', () => {
    expect(MESSAGES.integrite).toBe(
      'Le fichier de sauvegarde semble endommagé ou incomplet. Vérifie le fichier et essaie à nouveau.',
    );
    expect(MESSAGES.authentification).toBe(
      'Impossible de vérifier la sauvegarde. Le mot de passe est incorrect ou le fichier a été modifié. Vérifie ton mot de passe et réessaie.',
    );
    expect(MESSAGES.versionRecente).toBe(
      "Cette sauvegarde a été créée avec une version plus récente de KOMPT'PAS. Recharge le site pour vérifier si une mise à jour est disponible, puis réessaie.",
    );
  });

  it('ne vouvoie jamais', () => {
    const fichiers = readdirSync(join(racine, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    const fautes = fichiers.filter((fichier) => /\b(vous|votre|vos)\b/i.test(readFileSync(join(racine, 'src', fichier), 'utf8')));
    expect(fautes).toEqual([]);
  });

  it('garde le menu validé', () => {
    expect(MENU.map((entree) => entree.titre)).toEqual([
      'Accueil',
      'Mes cours',
      'Exercices',
      'Examens',
      'Mes erreurs',
      'Ma progression',
      'Favoris et à refaire',
      'Plan comptable',
      'Notes et brouillons',
      'Paramètres et données',
    ]);
  });

  it('formate les tailles', () => {
    expect([0, 1023, 2048, 5.5 * 1024 ** 2].map(taille)).toEqual(['0 octets', '1 023 octets', '2 Ko', '5,5 Mo'].map(espace));
  });
});

function espace(texte: string) {
  return texte.replace('1 023', new Intl.NumberFormat('fr-BE').format(1023));
}

describe('règles de coordination', () => {
  const maintenant = Date.parse('2027-03-01T12:00:00Z');
  const ilYA = (jours: number) => new Date(maintenant - jours * 86_400_000).toISOString();

  it('rappelle la sauvegarde seulement quand du travail récent n’est pas exporté', () => {
    const cas = (valeurs: Parameters<typeof rappelNecessaire>[0]) => rappelNecessaire(valeurs, maintenant);
    expect(cas({ profilCreeLe: ilYA(30) })).toBe(false);
    expect(cas({ profilCreeLe: ilYA(2), modifieLe: ilYA(0) })).toBe(false);
    expect(cas({ profilCreeLe: ilYA(8), modifieLe: ilYA(0) })).toBe(true);
    const sauvegarde = (jours: number) => ({ id: 'sauvegarde' as const, derniereLe: ilYA(jours) });
    expect(cas({ profilCreeLe: ilYA(90), modifieLe: ilYA(0), sauvegarde: sauvegarde(5) })).toBe(false);
    expect(cas({ profilCreeLe: ilYA(90), modifieLe: ilYA(1), sauvegarde: sauvegarde(20) })).toBe(true);
    expect(cas({ profilCreeLe: ilYA(90), modifieLe: ilYA(30), sauvegarde: sauvegarde(20) })).toBe(false);
    const reporte = { ...sauvegarde(20), rappelReporteAu: reporterRappel(maintenant) };
    expect(cas({ profilCreeLe: ilYA(90), modifieLe: ilYA(1), sauvegarde: reporte })).toBe(false);
  });

  it('garde les trois derniers exercices terminés, du plus récent au plus ancien', () => {
    const tentative = (id: string, termineeLe?: string) => ({ id, termineeLe }) as Tentative;
    const liste = [tentative('a', ilYA(4)), tentative('b'), tentative('c', ilYA(1)), tentative('d', ilYA(3)), tentative('e', ilYA(2))];
    expect(derniersTermines(liste).map((t) => t.id)).toEqual(['c', 'e', 'd']);
  });

  it('évalue la robustesse des mots de passe', () => {
    expect(robustesse('abc')).toBe('tropCourt');
    expect(robustesse('aaaaaaaaaaaaaaaaaa')).toBe('faible');
    expect(robustesse('motdepasse')).toBe('faible');
    expect(robustesse('Bilan2027!')).toBe('correct');
    expect(robustesse('un cheval mange du trèfle')).toBe('correct');
  });
});
