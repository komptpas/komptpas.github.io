/** Documents ouverts sur le bureau : annexes de l'exercice et PDF importés par l'étudiant. */
import { useEffect, useRef } from 'react';
import type { Annexe } from '../../contenu/types';
import { lireContenuDocument } from '../../coordination/documents';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { DocumentImporte } from '../../donnees/modeles';
import type { DocumentOuvert } from '../../metier/bureau/types';
import { Blocs } from '../composants/Blocs';
import { Icone } from '../composants/Icone';
import { Message } from '../composants/Message';
import { ChampPage, PagePdf, usePdf } from '../composants/PagePdf';
import { Fenetre } from './Fenetre';

const SANS_SOURCES = new Map();
export const cleAnnexe = (id: string) => `annexe:${id}`;
export const clePdf = (id: string) => `pdf:${id}`;
const borner = (zoom: number) => Math.round(Math.min(Math.max(zoom, 0.5), 3) * 100) / 100;

interface Props {
  ouverts: DocumentOuvert[];
  annexes: Annexe[];
  importes: DocumentImporte[];
  changer: (documents: DocumentOuvert[]) => void;
}

export function FenetresDocuments({ ouverts, annexes, importes, changer }: Props) {
  const modifier = (cle: string, changements: Partial<DocumentOuvert>) => changer(ouverts.map((d) => (d.cle === cle ? { ...d, ...changements } : d)));
  return (
    <div className="bureau-documents">
      {/* Ordre d'affichage fixe : seule la profondeur change, une page en cours de lecture n'est donc jamais rechargée. */}
      {ouverts
        .map((d, rang) => ({ d, rang }))
        .sort((a, b) => a.d.cle.localeCompare(b.d.cle))
        .map(({ d, rang }) => {
          if (!d.ouverte) return null;
          const annexe = annexes.find((a) => cleAnnexe(a.id) === d.cle);
          const importe = importes.find((x) => clePdf(x.id) === d.cle);
          if (!annexe && !importe) return null;
          const total = annexe ? annexe.pages.length : importe!.nbPages;
          const page = Math.min(d.page, total);
          return (
            <Fenetre
              key={d.cle}
              titre={annexe?.titre ?? importe!.nom}
              className="document-flottant"
              x={d.x}
              y={d.y}
              ordre={rang + 1}
              premierPlan={() => rang < ouverts.length - 1 && changer([...ouverts.filter((x) => x.cle !== d.cle), d])}
              deplacer={(x, y) => modifier(d.cle, { x, y })}
              taille={{ largeur: d.largeur, hauteur: d.hauteur }}
              redimensionner={(largeur, hauteur) => modifier(d.cle, { largeur, hauteur })}
              reduite={d.reduite}
              reduire={() => modifier(d.cle, { reduite: !d.reduite })}
              fermer={() => modifier(d.cle, { ouverte: false })}
            >
              <div className="lecteur-outils" role="toolbar" aria-label={`Navigation : ${annexe?.titre ?? importe!.nom}`}>
                {total > 1 && (
                  <>
                    <button className="bouton-icone" aria-label="Page précédente" disabled={page <= 1} onClick={() => modifier(d.cle, { page: page - 1, defilement: 0 })}>
                      <Icone nom="reduire" />
                    </button>
                    <ChampPage key={page} page={page} total={total} aller={(p) => modifier(d.cle, { page: Math.min(Math.max(p, 1), total), defilement: 0 })} />
                    <button className="bouton-icone" aria-label="Page suivante" disabled={page >= total} onClick={() => modifier(d.cle, { page: page + 1, defilement: 0 })}>
                      <Icone nom="agrandir" />
                    </button>
                  </>
                )}
                <span className="lecteur-zoom">
                  <button className="bouton-icone" aria-label="Réduire l'affichage" disabled={d.zoom <= 0.5} onClick={() => modifier(d.cle, { zoom: borner(d.zoom - 0.25) })}>
                    <Icone nom="moins" />
                  </button>
                  <span>{Math.round(d.zoom * 100)} %</span>
                  <button className="bouton-icone" aria-label="Agrandir l'affichage" disabled={d.zoom >= 3} onClick={() => modifier(d.cle, { zoom: borner(d.zoom + 0.25) })}>
                    <Icone nom="plus" />
                  </button>
                </span>
              </div>
              {annexe ? (
                <PageAnnexe key={page} annexe={annexe} page={page} zoom={d.zoom} depart={d.defilement ?? 0} surDefilement={(defilement) => modifier(d.cle, { defilement })} />
              ) : (
                <PageImportee id={importe!.id} page={page} zoom={d.zoom} depart={d.defilement ?? 0} surDefilement={(defilement) => modifier(d.cle, { defilement })} />
              )}
            </Fenetre>
          );
        })}
    </div>
  );
}

interface PropsPage {
  page: number;
  zoom: number;
  depart: number;
  surDefilement: (haut: number) => void;
}
/** Attend la fin du défilement avant de le retenir. */
function useRetenu(retenir: (haut: number) => void) {
  const rappel = useRef(retenir);
  rappel.current = retenir;
  const minuterie = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(minuterie.current), []);
  return (haut: number) => {
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => rappel.current(haut), 300);
  };
}

function PageAnnexe({ annexe, page, zoom, depart, surDefilement }: PropsPage & { annexe: Annexe }) {
  const cadre = useRef<HTMLDivElement>(null);
  const retenir = useRetenu(surDefilement);
  useEffect(() => {
    if (cadre.current) cadre.current.scrollTop = depart;
  }, []);
  return (
    <div ref={cadre} className="annexe-page" tabIndex={0} role="group" aria-label={`${annexe.titre}, page ${page}`} onScroll={(e) => retenir(Math.round(e.currentTarget.scrollTop))}>
      <div className={`annexe ${annexe.genre}`} style={{ zoom }}>
        <Blocs blocs={annexe.pages[page - 1] ?? []} sources={SANS_SOURCES} />
      </div>
    </div>
  );
}

function PageImportee({ id, ...page }: PropsPage & { id: string }) {
  const { profil } = useProfil();
  const { etat, valeur } = useDonnees(async () => (await lireContenuDocument(profil.id, id)) ?? null, [profil.id, id]);
  if (etat.statut === 'erreur' || valeur === null) return <Message type="erreur">Ce document n'a pas pu être lu.</Message>;
  if (!valeur) return <p role="status">Ouverture du document…</p>;
  return <PdfOuvert contenu={valeur} {...page} />;
}
function PdfOuvert({ contenu, page, zoom, depart, surDefilement }: PropsPage & { contenu: Blob }) {
  const { pdf, erreur } = usePdf(contenu);
  const retenir = useRetenu(surDefilement);
  if (erreur) return <Message type="erreur">{erreur}</Message>;
  if (!pdf) return <p role="status">Ouverture du PDF…</p>;
  return <PagePdf pdf={pdf} page={page} zoom={zoom} depart={depart} surDefilement={retenir} />;
}

/** Annexes relues hors du bureau, avec l'énoncé. */
export function AnnexesRelues({ annexes }: { annexes: Annexe[] }) {
  return annexes.map((a) => (
    <details key={a.id}>
      <summary>{a.titre}</summary>
      {a.pages.map((blocs, i) => (
        <div key={i} className={`annexe ${a.genre}`}>
          <Blocs blocs={blocs} sources={SANS_SOURCES} />
        </div>
      ))}
    </details>
  ));
}
