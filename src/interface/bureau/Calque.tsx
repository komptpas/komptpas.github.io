/** Dessins d'une feuille, et couche transparente qui reçoit les gestes des outils de dessin et de sélection. */
import { estMac } from '../appareil';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { hauteurDe, type Hauteurs } from '../../metier/bureau/contenu';
import { chemin, COULEURS, creerDessin, redresser, touche, type Crayon, type Point } from '../../metier/bureau/dessin';
import { LARGEUR_FEUILLE, type Dessin, type ElementBureau, type Forme } from '../../metier/bureau/types';

export type Outil = 'selection' | 'main' | 'gomme' | Forme;
const FORMES: Record<Forme, string> = { stylo: 'Tracé au stylo', surligneur: 'Surlignage', trait: 'Trait', fleche: 'Flèche', rectangle: 'Rectangle', ellipse: 'Ellipse' };
export const estForme = (outil: Outil | undefined): outil is Forme => !!outil && Object.hasOwn(FORMES, outil);

export interface ActionsCalque {
  dessiner: (dessin: Dessin) => void;
  /** `suite` : le geste continue, il s'annulera en une seule fois. */
  gommer: (ids: string[], suite: boolean) => void;
  deplacer: (ids: readonly string[], dx: number, dy: number, suite: boolean) => void;
  redimensionner: (id: string, largeur: number, hauteur: number, suite: boolean) => void;
  defiler: (dx: number, dy: number) => void;
}

function Trace({ dessin }: { dessin: Dessin }) {
  const surligneur = dessin.forme === 'surligneur';
  return (
    <path
      d={chemin(dessin)}
      fill="none"
      stroke={COULEURS[dessin.couleur]}
      strokeWidth={dessin.epaisseur}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeOpacity={surligneur ? 0.7 : 1}
    />
  );
}

export function Dessins({ dessins, hauteur, selection }: { dessins: Dessin[]; hauteur: number; selection: readonly string[] }) {
  if (dessins.length === 0) return null;
  return (
    <svg className="dessins" width={LARGEUR_FEUILLE} height={hauteur} role="group" aria-label={dessins.length > 1 ? `${dessins.length} dessins` : '1 dessin'}>
      {dessins.map((d) => (
        <g key={d.id} id={`element-${d.id}`} role="img" aria-label={FORMES[d.forme]}>
          <Trace dessin={d} />
          {selection.includes(d.id) && <rect className="dessin-cadre" x={d.x - 5} y={d.y - 5} width={d.largeur + 10} height={d.hauteur + 10} />}
        </g>
      ))}
    </svg>
  );
}

interface Props {
  feuilleId: string;
  hauteur: number;
  elements: ElementBureau[];
  hauteurs: Hauteurs;
  zoom: number;
  outil: Outil;
  crayon: Crayon;
  selection: readonly string[];
  selectionner: (ids: string[]) => void;
  actions: ActionsCalque;
}
type Geste =
  | { type: 'tracer'; points: Point[] }
  | { type: 'gommer'; dernier: Point; commence: boolean }
  | { type: 'deplacer'; depart: Point; fait: Point; ids: readonly string[]; commence: boolean }
  | { type: 'cadrer'; depart: Point; fin: Point; avant: readonly string[] }
  | { type: 'etirer'; depart: Point; dessin: Dessin; commence: boolean }
  | { type: 'defiler'; x: number; y: number };

export function Calque({ feuilleId, hauteur, elements, hauteurs, zoom, outil, crayon, selection, selectionner, actions }: Props) {
  const geste = useRef<Geste>(undefined);
  const [, rafraichir] = useState(0);
  const dessins = elements.filter((e): e is Dessin => e.type === 'dessin');
  const marge = 6 / Math.min(zoom, 1);

  const cadre = useRef<HTMLDivElement>(null);
  const lire = (e: { clientX: number; clientY: number }): Point => {
    const { left, top } = cadre.current!.getBoundingClientRect();
    return { x: (e.clientX - left) / zoom, y: (e.clientY - top) / zoom };
  };
  const borner = ({ x, y }: Point) => ({ x: Math.min(Math.max(x, 0), LARGEUR_FEUILLE), y: Math.min(Math.max(y, 0), hauteur) });
  const sous = (p: Point) =>
    dessins.findLast((d) => touche(d, p, marge)) ??
    elements.findLast((e) => e.type !== 'dessin' && p.x >= e.x && p.x <= e.x + e.largeur && p.y >= e.y && p.y <= e.y + hauteurDe(e, hauteurs));
  const cadres = () => elements.filter((e) => e.type !== 'dessin').map((e) => ({ x: e.x, y: e.y, largeur: e.largeur, hauteur: hauteurDe(e, hauteurs) }));
  const formeEnCours = (points: Point[]) => (outil === 'trait' ? redresser(points[0]!, points.at(-1)!, cadres()) : points);

  const debuter = (e: PointerEvent<HTMLElement>) => {
    // Sur Mac, Ctrl + clic est un clic droit.
    if (e.button !== 0 || (e.ctrlKey && estMac())) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = lire(e);
    if (outil === 'main') geste.current = { type: 'defiler', x: e.clientX, y: e.clientY };
    else if (outil === 'gomme') {
      geste.current = { type: 'gommer', dernier: p, commence: false };
      gommer(p);
    } else if (outil === 'selection') {
      const cible = sous(p);
      if (!cible) geste.current = { type: 'cadrer', depart: p, fin: p, avant: e.shiftKey ? selection : [] };
      else {
        const ids = e.shiftKey ? (selection.includes(cible.id) ? selection.filter((id) => id !== cible.id) : [...selection, cible.id]) : selection.includes(cible.id) ? selection : [cible.id];
        selectionner([...ids]);
        geste.current = { type: 'deplacer', depart: p, fait: { x: 0, y: 0 }, ids, commence: false };
      }
    } else geste.current = { type: 'tracer', points: [borner(p)] };
    rafraichir((n) => n + 1);
  };

  const gommer = (p: Point) => {
    const g = geste.current;
    if (g?.type !== 'gommer') return;
    // Un geste rapide saute des points : on vérifie aussi le chemin entre deux positions.
    const pas = Math.max(1, Math.ceil(Math.hypot(p.x - g.dernier.x, p.y - g.dernier.y) / 4));
    const touches = dessins.filter((d) =>
      Array.from({ length: pas }, (_, i) => ({ x: g.dernier.x + ((p.x - g.dernier.x) * (i + 1)) / pas, y: g.dernier.y + ((p.y - g.dernier.y) * (i + 1)) / pas })).some((q) => touche(d, q, marge)),
    );
    g.dernier = p;
    if (touches.length === 0) return;
    actions.gommer(touches.map((d) => d.id), g.commence);
    g.commence = true;
  };

  const suivre = (e: PointerEvent) => {
    const g = geste.current;
    if (!g) return;
    const p = lire(e);
    if (g.type === 'defiler') {
      actions.defiler(g.x - e.clientX, g.y - e.clientY);
      Object.assign(g, { x: e.clientX, y: e.clientY });
      return;
    }
    if (g.type === 'gommer') return gommer(p);
    if (g.type === 'deplacer') {
      const vise = { x: Math.round(p.x - g.depart.x), y: Math.round(p.y - g.depart.y) };
      if (!g.commence && Math.hypot(vise.x, vise.y) < 3) return;
      if (vise.x === g.fait.x && vise.y === g.fait.y) return;
      actions.deplacer(g.ids, vise.x - g.fait.x, vise.y - g.fait.y, g.commence);
      Object.assign(g, { fait: vise, commence: true });
      return;
    }
    if (g.type === 'etirer') {
      actions.redimensionner(g.dessin.id, Math.max(4, Math.min(g.dessin.largeur + p.x - g.depart.x, LARGEUR_FEUILLE - g.dessin.x)), Math.max(4, g.dessin.hauteur + p.y - g.depart.y), g.commence);
      g.commence = true;
      return;
    }
    if (g.type === 'cadrer') g.fin = p;
    else if (outil === 'stylo' || outil === 'surligneur') {
      const evenements = e.nativeEvent.getCoalescedEvents?.() ?? [];
      g.points.push(...(evenements.length > 0 ? evenements : [e]).map((x) => borner(lire(x))));
    } else g.points = [g.points[0]!, borner(p)];
    rafraichir((n) => n + 1);
  };

  const finir = () => {
    const g = geste.current;
    geste.current = undefined;
    rafraichir((n) => n + 1);
    if (g?.type === 'cadrer') {
      const [x1, x2] = [g.depart.x, g.fin.x].sort((a, b) => a - b) as [number, number];
      const [y1, y2] = [g.depart.y, g.fin.y].sort((a, b) => a - b) as [number, number];
      const dedans = elements.filter((e) => e.x >= x1 && e.x + e.largeur <= x2 && e.y >= y1 && e.y + hauteurDe(e, hauteurs) <= y2).map((e) => e.id);
      selectionner([...new Set([...g.avant, ...dedans])]);
    }
    if (g?.type === 'tracer' && estForme(outil)) {
      const dessin = creerDessin(outil, formeEnCours(g.points), crayon, feuilleId);
      if (dessin) actions.dessiner(dessin);
    }
  };
  const abandonner = () => {
    geste.current = undefined;
    rafraichir((n) => n + 1);
  };

  const g = geste.current;
  const apercu = g?.type === 'tracer' && estForme(outil) ? creerDessin(outil, formeEnCours(g.points), crayon, feuilleId) : null;
  const seul = outil === 'selection' && selection.length === 1 ? dessins.find((d) => d.id === selection[0]) : undefined;
  const clavierTaille = (e: KeyboardEvent) => {
    const pas = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!pas || !seul) return;
    e.preventDefault();
    e.stopPropagation();
    actions.redimensionner(seul.id, Math.max(4, seul.largeur + pas[0]!), Math.max(4, seul.hauteur + pas[1]!), false);
  };
  return (
    <div ref={cadre} className={`calque ${outil}`} data-calque={feuilleId} onPointerDown={debuter} onPointerMove={suivre} onPointerUp={finir} onPointerCancel={abandonner}>
      <svg width={LARGEUR_FEUILLE} height={hauteur} aria-hidden="true">
        {apercu && <Trace dessin={apercu} />}
        {g?.type === 'cadrer' && (
          <rect className="dessin-cadre" x={Math.min(g.depart.x, g.fin.x)} y={Math.min(g.depart.y, g.fin.y)} width={Math.abs(g.fin.x - g.depart.x)} height={Math.abs(g.fin.y - g.depart.y)} />
        )}
      </svg>
      {seul && (
        <button
          className="dessin-taille"
          aria-label="Changer la taille du dessin"
          style={{ left: seul.x + seul.largeur + 5, top: seul.y + seul.hauteur + 5 }}
          onKeyDown={clavierTaille}
          onPointerDown={(e) => {
            e.stopPropagation();
            // La couche garde le geste, même si le pointeur quitte la poignée.
            cadre.current!.setPointerCapture?.(e.pointerId);
            geste.current = { type: 'etirer', depart: lire(e), dessin: seul, commence: false };
          }}
        />
      )}
    </div>
  );
}
