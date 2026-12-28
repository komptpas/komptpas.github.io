/** Feuilles de travail : affichage, sélection, déplacement et redimensionnement des éléments. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { hauteurDe, LARGEUR_MIN, type Hauteurs } from '../../metier/bureau/contenu';
import type { Crayon } from '../../metier/bureau/dessin';
import { HAUTEUR_FEUILLE, LARGEUR_FEUILLE, type ContenuBureau, type Dessin, type ElementBureau, type Feuille, type Journal, type Papier } from '../../metier/bureau/types';
import type { Question } from '../../metier/exercices/types';
import { Icone } from '../composants/Icone';
import { Calque, Dessins, type ActionsCalque, type Outil } from './Calque';
import { VueBilan, VueCompteT, VueFiche, VueJournal, VueReponses, VueTexte } from './Elements';

export const NOMS: Record<ElementBureau['type'], string> = {
  compteT: 'Compte en T',
  fiche: 'Fiche de compte',
  journal: 'Livre-journal',
  bilan: 'Bilan',
  reponses: 'Tableau de réponses',
  texte: 'Zone de texte',
  dessin: 'Dessin',
};
const AIMANT = 7;
/** Emplacement fixe de la barre d'actions : toujours visible, quel que soit le zoom ou la place de l'élément. */
export const PLACE_BARRE = 'bureau-contexte';

/** Actions possibles sur les feuilles ; absentes, tout est en lecture seule. */
export interface ActionsFeuilles extends ActionsCalque {
  modifier: (id: string, changements: Partial<ElementBureau>, cle?: string) => void;
  dupliquer: (ids: readonly string[]) => void;
  supprimer: (ids: readonly string[]) => void;
  /** Transfère une sélection sur une autre feuille. */
  transferer: (ids: readonly string[], feuilleId: string) => void;
  garderModele?: (nom: string, journal: Journal) => void;
  surHauteur: (id: string, hauteur: number) => void;
  papier: (feuilleId: string, papier: Papier) => void;
  dupliquerFeuille: (id: string) => void;
  deplacerFeuille: (id: string, decalage: 1 | -1) => void;
  supprimerFeuille: (id: string) => void;
}

interface Commun {
  contenu: ContenuBureau;
  zoom: number;
  questions: Question[];
  equilibre?: boolean;
  selection?: readonly string[];
  selectionner?: (ids: string[]) => void;
  /** Outil de dessin ou de sélection en main ; absent, on écrit dans les tableaux. */
  outil?: Outil;
  crayon?: Crayon;
  actions?: ActionsFeuilles;
  /** Coupe le bas vide des feuilles, pour comparer deux travaux. */
  compact?: boolean;
  /** Éléments où une vérification a trouvé une erreur. */
  signales?: ReadonlySet<string>;
}

export function Feuilles({ feuilles, ...commun }: Commun & { feuilles: Feuille[] }) {
  const [hauteurs, setHauteurs] = useState<Hauteurs>(new Map());
  const { actions } = commun;
  const surHauteur = (id: string, hauteur: number) => {
    setHauteurs((avant) => (avant.get(id) === hauteur ? avant : new Map(avant).set(id, hauteur)));
    actions?.surHauteur(id, hauteur);
  };
  return feuilles.map((feuille) => <UneFeuille key={feuille.id} feuille={feuille} hauteurs={hauteurs} surHauteur={surHauteur} {...commun} />);
}

function UneFeuille({ feuille, hauteurs, surHauteur, ...commun }: Commun & { feuille: Feuille; hauteurs: Hauteurs; surHauteur: (id: string, h: number) => void }) {
  const { contenu, zoom, actions, selectionner, selection = [], outil, crayon } = commun;
  const rang = contenu.feuilles.findIndex((f) => f.id === feuille.id);
  const elements = contenu.elements.filter((e) => e.feuilleId === feuille.id);
  // Une feuille s'allonge si son contenu grandit : rien n'est jamais coupé.
  const hauteur = Math.max(commun.compact ? 200 : HAUTEUR_FEUILLE, ...elements.map((e) => e.y + (e.type === 'dessin' ? e.hauteur : (hauteurs.get(e.id) ?? 0)) + 32));
  const poses = elements.filter((e) => e.type !== 'dessin');
  return (
    <section className="feuille-cadre" aria-label={`Feuille ${rang + 1}`} data-cadre={feuille.id}>
      <div className="feuille-entete">
        <strong>Feuille {rang + 1}</strong>
        {actions && (
          <details className="feuille-menu">
            <summary aria-label={`Options de la feuille ${rang + 1}`}>Options</summary>
            <div>
              <label>
                Papier{' '}
                <select value={feuille.papier} onChange={(e) => actions.papier(feuille.id, e.target.value as Papier)}>
                  <option value="blanche">Blanc</option>
                  <option value="quadrillee">Quadrillé</option>
                  <option value="lignee">Ligné</option>
                </select>
              </label>
              <button onClick={() => actions.dupliquerFeuille(feuille.id)}>Dupliquer la feuille</button>
              <button disabled={rang === 0} onClick={() => actions.deplacerFeuille(feuille.id, -1)}>
                Placer avant
              </button>
              <button disabled={rang === contenu.feuilles.length - 1} onClick={() => actions.deplacerFeuille(feuille.id, 1)}>
                Placer après
              </button>
              <button disabled={contenu.feuilles.length === 1} onClick={() => actions.supprimerFeuille(feuille.id)}>
                Supprimer la feuille
              </button>
            </div>
          </details>
        )}
      </div>
      <div className="feuille-place" data-longue={hauteur > HAUTEUR_FEUILLE || undefined} style={{ width: LARGEUR_FEUILLE * zoom, height: hauteur * zoom }}>
        <div
          className={`feuille ${feuille.papier}`}
          data-feuille={feuille.id}
          style={{ width: LARGEUR_FEUILLE, height: hauteur, transform: `scale(${zoom})` }}
          onPointerDown={(e) => e.target === e.currentTarget && selectionner?.([])}
        >
          {elements.length === 0 && actions && <p className="feuille-vide">Feuille vide. Ouvre « Outils » pour y placer un tableau ou dessiner.</p>}
          {poses.map((element) => (
            <Cadre key={element.id} element={element} voisins={poses} hauteurs={hauteurs} surHauteur={surHauteur} {...commun} />
          ))}
          <Dessins dessins={elements.filter((e): e is Dessin => e.type === 'dessin')} hauteur={hauteur} selection={selection} />
          {outil && crayon && actions && (
            <Calque key={outil} feuilleId={feuille.id} hauteur={hauteur} elements={elements} hauteurs={hauteurs} zoom={zoom} outil={outil} crayon={crayon} selection={selection} selectionner={(ids) => selectionner?.(ids)} actions={actions} />
          )}
        </div>
      </div>
    </section>
  );
}

function Cadre({ element, voisins, hauteurs, surHauteur, ...commun }: Commun & { element: ElementBureau; voisins: ElementBureau[]; hauteurs: Hauteurs; surHauteur: (id: string, h: number) => void }) {
  const { contenu, zoom, questions, equilibre = false, selection, selectionner, actions, signales } = commun;
  const ref = useRef<HTMLDivElement>(null);
  const [glisse, setGlisse] = useState<{ x: number; y: number; largeur: number }>();
  const depart = useRef<{ px: number; py: number; geste: 'deplacer' | 'largeur' }>(undefined);
  const lectureSeule = !actions;
  const choisi = !!selection?.includes(element.id) && !lectureSeule;
  const seul = choisi && selection!.length === 1;

  const mesurer = useRef(surHauteur);
  mesurer.current = surHauteur;
  useEffect(() => {
    const cible = ref.current;
    if (!cible) return;
    const relever = () => mesurer.current(element.id, cible.offsetHeight);
    relever();
    if (typeof ResizeObserver === 'undefined') return;
    const observateur = new ResizeObserver(relever);
    observateur.observe(cible);
    return () => observateur.disconnect();
  }, [element.id]);

  /** Attire doucement vers les bords des éléments voisins. */
  const aimanter = (valeur: number, reperes: number[]) => reperes.find((r) => Math.abs(r - valeur) <= AIMANT) ?? valeur;
  const autres = voisins.filter((v) => v.id !== element.id);
  const placer = (x: number, y: number) => ({
    x: Math.round(Math.min(Math.max(aimanter(x, [32, ...autres.flatMap((v) => [v.x, v.x + v.largeur + 20])]), 0), LARGEUR_FEUILLE - 80)),
    y: Math.round(Math.max(aimanter(y, [32, ...autres.flatMap((v) => [v.y, v.y + hauteurDe(v, hauteurs) + 24])]), 0)),
  });
  const etirer = (largeur: number) =>
    Math.round(Math.min(Math.max(aimanter(largeur, autres.filter((v) => v.type === element.type).map((v) => v.largeur)), LARGEUR_MIN[element.type]), LARGEUR_FEUILLE - 16));

  const debuter = (geste: 'deplacer' | 'largeur') => (e: PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    selectionner?.([element.id]);
    depart.current = { px: e.clientX, py: e.clientY, geste };
  };
  const suivre = (e: PointerEvent) => {
    const d = depart.current;
    if (!d) return;
    const [dx, dy] = [(e.clientX - d.px) / zoom, (e.clientY - d.py) / zoom];
    if (d.geste === 'largeur') setGlisse({ x: element.x, y: element.y, largeur: etirer(element.largeur + dx) });
    else setGlisse({ ...placer(element.x + dx, element.y + dy), largeur: element.largeur });
  };
  const finir = (e: PointerEvent) => {
    const d = depart.current;
    depart.current = undefined;
    setGlisse(undefined);
    if (!d || !glisse || !actions) return;
    if (d.geste === 'largeur') return actions.modifier(element.id, { largeur: glisse.largeur });
    // Lâché au-dessus d'une autre feuille : l'élément y est transféré.
    const cible = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n instanceof HTMLElement && n.dataset.feuille) as HTMLElement | undefined;
    if (cible && cible.dataset.feuille !== element.feuilleId) {
      const cadre = cible.getBoundingClientRect();
      const x = (e.clientX - cadre.left) / zoom - (d.px - (ref.current!.parentElement!.getBoundingClientRect().left + element.x * zoom)) / zoom;
      const y = (e.clientY - cadre.top) / zoom;
      actions.modifier(element.id, { feuilleId: cible.dataset.feuille, x: Math.round(Math.min(Math.max(x, 0), LARGEUR_FEUILLE - 80)), y: Math.round(Math.max(y, 0)) });
    } else if (glisse.x !== element.x || glisse.y !== element.y) actions.modifier(element.id, { x: glisse.x, y: glisse.y });
  };
  const annulerGeste = () => {
    depart.current = undefined;
    setGlisse(undefined);
  };
  const clavier = (geste: 'deplacer' | 'largeur') => (e: KeyboardEvent) => {
    const pas = e.shiftKey ? 1 : 10;
    const [dx, dy] = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key] ?? [0, 0];
    if (!dx && !dy) return;
    e.preventDefault();
    e.stopPropagation();
    if (geste === 'largeur') actions?.modifier(element.id, { largeur: Math.min(Math.max(element.largeur + dx!, LARGEUR_MIN[element.type]), LARGEUR_FEUILLE - 16) }, 'largeur');
    else actions?.modifier(element.id, { x: Math.min(Math.max(element.x + dx!, 0), LARGEUR_FEUILLE - 80), y: Math.max(element.y + dy!, 0) }, 'position');
  };
  const gestes = { onPointerMove: suivre, onPointerUp: finir, onPointerCancel: annulerGeste };

  const barre = (commandes: ReactNode) => {
    const place = seul && document.getElementById(PLACE_BARRE);
    if (!place) return null;
    return createPortal(
      <div className="element-barre" role="toolbar" aria-label={`Actions : ${NOMS[element.type]}`}>
        <strong>{NOMS[element.type]}</strong>
        {commandes}
        {element.type !== 'reponses' && <button onClick={() => actions!.dupliquer([element.id])}>Dupliquer</button>}
        {contenu.feuilles.length > 1 && (
          <select aria-label="Déplacer vers une autre feuille" value={element.feuilleId} onChange={(e) => actions!.transferer([element.id], e.target.value)}>
            {contenu.feuilles.map((f, i) => (
              <option key={f.id} value={f.id}>
                Feuille {i + 1}
              </option>
            ))}
          </select>
        )}
        {element.type !== 'texte' && element.type !== 'reponses' && (
          <button aria-pressed={!!element.brouillon} onClick={() => actions!.modifier(element.id, { brouillon: !element.brouillon })}>
            Brouillon
          </button>
        )}
        <button onClick={() => actions!.supprimer([element.id])}>
          <Icone nom="corbeille" /> Supprimer
        </button>
      </div>,
      place,
    );
  };
  const modifier = (changements: object, cle?: string) => actions?.modifier(element.id, changements, cle && `${element.id}/${cle}`);
  const props = { lectureSeule, modifier, barre };
  const position = glisse ?? element;
  return (
    <div
      ref={ref}
      id={`element-${element.id}`}
      data-element={element.id}
      className={`element${choisi ? ' choisi' : ''}${glisse ? ' glisse' : ''}${element.brouillon ? ' brouillon' : ''}${signales?.has(element.id) ? ' signale' : ''}`}
      style={{ left: position.x, top: position.y, width: position.largeur }}
      onFocus={() => !choisi && selectionner?.([element.id])}
      onPointerDown={() => selectionner?.([element.id])}
    >
      {actions && (
        <>
          <button className="element-poignee" aria-label={`Déplacer : ${NOMS[element.type]}`} onPointerDown={debuter('deplacer')} onKeyDown={clavier('deplacer')} {...gestes} />
          <button className="element-largeur" aria-label={`Changer la largeur : ${NOMS[element.type]}`} onPointerDown={debuter('largeur')} onKeyDown={clavier('largeur')} {...gestes} />
        </>
      )}
      {element.brouillon && <span className="element-etiquette">Brouillon, non corrigé</span>}
      {signales?.has(element.id) && <span className="element-etiquette alerte">À revoir</span>}
      {element.type === 'compteT' && <VueCompteT element={element} {...props} />}
      {element.type === 'fiche' && <VueFiche element={element} {...props} />}
      {element.type === 'journal' && <VueJournal element={element} garderModele={actions?.garderModele} {...props} />}
      {element.type === 'bilan' && <VueBilan element={element} equilibre={equilibre} {...props} />}
      {element.type === 'reponses' && <VueReponses element={element} questions={questions} {...props} />}
      {element.type === 'texte' && <VueTexte element={element} {...props} />}
    </div>
  );
}
