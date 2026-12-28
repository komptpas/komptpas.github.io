import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icone } from '../composants/Icone';

interface Props {
  titre: string;
  x: number;
  y: number;
  deplacer: (x: number, y: number) => void;
  fermer?: () => void;
  /** Boutons propres à la fenêtre, à côté de sa croix. */
  commandes?: ReactNode;
  className?: string;
  /** Présents, la fenêtre s'agrandit par son coin. */
  taille?: { largeur: number; hauteur: number };
  redimensionner?: (largeur: number, hauteur: number) => void;
  /** Présent, la fenêtre peut être réduite à sa barre de titre. */
  reduite?: boolean;
  reduire?: () => void;
  /** Rang d'empilement, quand plusieurs fenêtres se recouvrent. */
  ordre?: number;
  premierPlan?: () => void;
  children: ReactNode;
}
const TAILLE_MIN = { largeur: 260, hauteur: 160 };

/** Fenêtre flottante du bureau : déplaçable à la souris, au doigt ou avec les flèches du clavier. */
export function Fenetre({ titre, x, y, deplacer, fermer, commandes, className = '', taille, redimensionner, reduite = false, reduire, ordre, premierPlan, children }: Props) {
  const id = useId();
  const cadre = useRef<HTMLElement>(null);
  const [glisse, setGlisse] = useState<{ x: number; y: number }>();
  const depart = useRef<{ px: number; py: number }>(undefined);

  // Largeur libre à gauche : la fenêtre entière, croix comprise, reste à l'écran quand celui-ci rétrécit.
  const [xMax, setXMax] = useState(Infinity);
  useLayoutEffect(() => {
    const element = cadre.current;
    const parent = element?.offsetParent;
    if (!element || !parent || typeof ResizeObserver === 'undefined') return;
    const mesurer = () => setXMax(Math.max(0, parent.clientWidth - element.offsetWidth));
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(element);
    observateur.observe(parent);
    return () => observateur.disconnect();
  }, []);

  const borner = (nx: number, ny: number) => {
    const parent = cadre.current?.offsetParent as HTMLElement | null;
    // La barre de titre reste toujours atteignable.
    const h = parent?.clientHeight ?? 9999;
    return { x: Math.round(Math.min(Math.max(nx, 0), xMax)), y: Math.round(Math.min(Math.max(ny, 0), Math.max(0, h - 48))) };
  };
  const debuter = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    depart.current = { px: e.clientX - Math.min(x, xMax), py: e.clientY - y };
  };
  const suivre = (e: PointerEvent) => {
    if (depart.current) setGlisse(borner(e.clientX - depart.current.px, e.clientY - depart.current.py));
  };
  const finir = () => {
    if (glisse) deplacer(glisse.x, glisse.y);
    depart.current = undefined;
    setGlisse(undefined);
  };
  const clavier = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const pas = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (!pas) return;
    e.preventDefault();
    const suite = borner(Math.min(x, xMax) + pas[0]!, y + pas[1]!);
    deplacer(suite.x, suite.y);
  };

  const [etire, setEtire] = useState<{ largeur: number; hauteur: number }>();
  const coin = useRef<{ px: number; py: number }>(undefined);
  const limiter = (largeur: number, hauteur: number) => ({ largeur: Math.round(Math.max(largeur, TAILLE_MIN.largeur)), hauteur: Math.round(Math.max(hauteur, TAILLE_MIN.hauteur)) });
  const finirCoin = () => {
    if (etire) redimensionner?.(etire.largeur, etire.hauteur);
    coin.current = undefined;
    setEtire(undefined);
  };
  const dimensions = etire ?? taille;
  const position = glisse ?? { x, y };
  return (
    <section ref={cadre} className={`fenetre ${className}`} onPointerDownCapture={premierPlan} onFocusCapture={premierPlan} style={{
        zIndex: ordre,
        left: Math.min(position.x, xMax),
        top: `min(${position.y}px, calc(100% - 3rem))`,
        ...(dimensions ? { width: `min(${dimensions.largeur}px, calc(100% - 1rem))`, height: reduite ? 'auto' : dimensions.hauteur, maxHeight: `calc(100% - min(${position.y}px, 100% - 3rem))` } : {}),
      }} aria-labelledby={id}>
      <div
        className="fenetre-barre"
        tabIndex={0}
        role="group"
        aria-label={`Fenêtre ${titre}, flèches pour la déplacer`}
        onPointerDown={debuter}
        onPointerMove={suivre}
        onPointerUp={finir}
        onPointerCancel={finir}
        onKeyDown={clavier}
      >
        <h2 id={id}>{titre}</h2>
        {commandes}
        {reduire && (
          <button className="bouton-icone" aria-expanded={!reduite} aria-label={`${reduite ? 'Rétablir' : 'Réduire'} : ${titre}`} title={reduite ? 'Rétablir' : 'Réduire'} onClick={reduire}>
            <Icone nom={reduite ? 'plus' : 'moins'} />
          </button>
        )}
        {fermer && (
          <button className="bouton-icone" aria-label={`Fermer : ${titre}`} onClick={fermer}>
            <Icone nom="fermer" />
          </button>
        )}
      </div>
      <div className="fenetre-corps" hidden={reduite}>
        {children}
      </div>
      {redimensionner && taille && !reduite && (
        <button
          className="fenetre-coin"
          aria-label={`Changer la taille : ${titre}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            coin.current = { px: e.clientX - taille.largeur, py: e.clientY - taille.hauteur };
          }}
          onPointerMove={(e) => coin.current && setEtire(limiter(e.clientX - coin.current.px, e.clientY - coin.current.py))}
          onPointerUp={finirCoin}
          onPointerCancel={finirCoin}
          onKeyDown={(e) => {
            const pas = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
            if (!pas) return;
            e.preventDefault();
            const suite = limiter(taille.largeur + pas[0]!, taille.hauteur + pas[1]!);
            redimensionner(suite.largeur, suite.hauteur);
          }}
        />
      )}
    </section>
  );
}
