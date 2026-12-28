/** Dessins de la feuille : de simples suites de points, sans image. */
import type { Couleur, Dessin, Forme } from './types';

export interface Point {
  x: number;
  y: number;
}
export interface Crayon {
  epaisseur: number;
  couleur: Couleur;
}
const PRECISION = 10_000;
const TOLERANCE = 0.6;
export const COULEURS: Record<Couleur, string> = { encre: '#2b2320', bleu: '#1f4e8c', bordeaux: '#7a1f2d', jaune: '#ffd84d' };
export const EPAISSEURS: Record<'trait' | 'surligneur', [number, string][]> = {
  trait: [[1.5, 'Fin'], [3, 'Moyen'], [5, 'Épais']],
  surligneur: [[12, 'Fin'], [18, 'Moyen'], [26, 'Épais']],
};

function distanceSegment({ x, y }: Point, a: Point, b: Point) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const longueur = dx * dx + dy * dy;
  const t = longueur === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / longueur));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}

/** Retire les points inutiles d'un tracé : le dessin reste identique à l'œil et léger à enregistrer. */
export function simplifier(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const gardes = new Set([0, points.length - 1]);
  const pile: [number, number][] = [[0, points.length - 1]];
  while (pile.length > 0) {
    const [debut, fin] = pile.pop()!;
    let [rang, ecart] = [-1, TOLERANCE];
    for (let i = debut + 1; i < fin; i++) {
      const d = distanceSegment(points[i]!, points[debut]!, points[fin]!);
      if (d > ecart) [rang, ecart] = [i, d];
    }
    if (rang < 0) continue;
    gardes.add(rang);
    pile.push([debut, rang], [rang, fin]);
  }
  return points.filter((_, i) => gardes.has(i));
}

/** `null` si le geste est trop court pour être une forme voulue. */
export function creerDessin(forme: Forme, traces: Point[], crayon: Crayon, feuilleId: string): Dessin | null {
  const libre = forme === 'stylo' || forme === 'surligneur';
  const points = libre ? simplifier(traces) : [traces[0]!, traces.at(-1)!];
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [largeur, hauteur] = [Math.max(...xs) - x, Math.max(...ys) - y];
  if (!libre && Math.max(largeur, hauteur) < 4) return null;
  const relatif = (valeur: number, etendue: number) => (etendue === 0 ? 0 : Math.round((valeur / etendue) * PRECISION));
  return {
    id: crypto.randomUUID(),
    type: 'dessin',
    feuilleId,
    forme,
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    largeur: Math.round(largeur * 10) / 10,
    hauteur: Math.round(hauteur * 10) / 10,
    points: points.flatMap((p) => [relatif(p.x - x, largeur), relatif(p.y - y, hauteur)]),
    ...crayon,
  };
}

/** Points du dessin sur la feuille. */
export function pointsDe({ x, y, largeur, hauteur, points }: Dessin): Point[] {
  return Array.from({ length: points.length / 2 }, (_, i) => ({ x: x + (points[2 * i]! / PRECISION) * largeur, y: y + (points[2 * i + 1]! / PRECISION) * hauteur }));
}

/** Contour suivi pour savoir si le pointeur touche le dessin. */
function contour(dessin: Dessin): Point[] {
  const { x, y, largeur, hauteur } = dessin;
  if (dessin.forme === 'rectangle') return [[x, y], [x + largeur, y], [x + largeur, y + hauteur], [x, y + hauteur], [x, y]].map(([a, b]) => ({ x: a!, y: b! }));
  if (dessin.forme === 'ellipse') {
    return Array.from({ length: 33 }, (_, i) => ({ x: x + (largeur / 2) * (1 + Math.cos((i * Math.PI) / 16)), y: y + (hauteur / 2) * (1 + Math.sin((i * Math.PI) / 16)) }));
  }
  return pointsDe(dessin);
}

export function touche(dessin: Dessin, point: Point, marge: number): boolean {
  const ligne = contour(dessin);
  const seuil = marge + dessin.epaisseur / 2;
  if (point.x < dessin.x - seuil || point.x > dessin.x + dessin.largeur + seuil || point.y < dessin.y - seuil || point.y > dessin.y + dessin.hauteur + seuil) return false;
  if (ligne.length === 1) return Math.hypot(point.x - ligne[0]!.x, point.y - ligne[0]!.y) <= seuil;
  return ligne.some((p, i) => i > 0 && distanceSegment(point, ligne[i - 1]!, p) <= seuil);
}

const n = (valeur: number) => Math.round(valeur * 10) / 10;
/** Chemin SVG du dessin. */
export function chemin(dessin: Dessin): string {
  const { forme, x, y, largeur, hauteur, epaisseur } = dessin;
  if (forme === 'rectangle') return `M${n(x)} ${n(y)}h${n(largeur)}v${n(hauteur)}h${n(-largeur)}z`;
  if (forme === 'ellipse') {
    const [rx, ry] = [largeur / 2, hauteur / 2];
    return `M${n(x)} ${n(y + ry)}a${n(rx)} ${n(ry)} 0 1 0 ${n(largeur)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-largeur)} 0z`;
  }
  const points = pointsDe(dessin);
  const [premier, dernier] = [points[0]!, points.at(-1)!];
  if (forme === 'trait' || forme === 'fleche') {
    const corps = `M${n(premier.x)} ${n(premier.y)}L${n(dernier.x)} ${n(dernier.y)}`;
    if (forme === 'trait') return corps;
    const angle = Math.atan2(dernier.y - premier.y, dernier.x - premier.x);
    const pointe = 7 + epaisseur * 2;
    const aile = (ecart: number) => `${n(dernier.x - pointe * Math.cos(angle + ecart))} ${n(dernier.y - pointe * Math.sin(angle + ecart))}`;
    return `${corps}M${aile(0.45)}L${n(dernier.x)} ${n(dernier.y)}L${aile(-0.45)}`;
  }
  // Courbe passant par le milieu de chaque segment : l'écriture paraît souple.
  if (points.length === 1) return `M${n(premier.x)} ${n(premier.y)}h0.1`;
  let d = `M${n(premier.x)} ${n(premier.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [p, s] = [points[i]!, points[i + 1]!];
    d += `Q${n(p.x)} ${n(p.y)} ${n((p.x + s.x) / 2)} ${n((p.y + s.y) / 2)}`;
  }
  return `${d}L${n(dernier.x)} ${n(dernier.y)}`;
}

const AIMANT = 7;
/**
 * Aide discrète à l'alignement d'un trait : il devient droit s'il est presque droit, et ses bouts
 * rejoignent les bords d'un compte ou d'un tableau tout proche.
 */
export function redresser(debut: Point, fin: Point, cadres: { x: number; y: number; largeur: number; hauteur: number }[]): Point[] {
  const angle = Math.abs((Math.atan2(fin.y - debut.y, fin.x - debut.x) * 180) / Math.PI);
  const proches = cadres.filter((c) => [debut, fin].some((p) => p.x > c.x - 20 && p.x < c.x + c.largeur + 20 && p.y > c.y - 20 && p.y < c.y + c.hauteur + 40));
  const attirer = (valeur: number, reperes: number[]) => reperes.find((r) => Math.abs(r - valeur) <= AIMANT) ?? valeur;
  const enX = proches.flatMap((c) => [c.x, c.x + c.largeur / 2, c.x + c.largeur]);
  if (Math.min(angle, 180 - angle) < 6) {
    const y = Math.round(debut.y);
    return [{ x: attirer(debut.x, enX), y }, { x: attirer(fin.x, enX), y }];
  }
  if (Math.abs(angle - 90) < 6) {
    const x = attirer(debut.x, enX);
    return [{ x, y: debut.y }, { x, y: fin.y }];
  }
  return [debut, fin];
}
