/** Affichage d'un PDF page par page, dans le lecteur et sur le bureau. */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dessinerPage, ouvrirPdf, type Rendu } from '../../documents/pdf';
import { messageErreur } from '../texte';
import { Message } from './Message';

export function usePdf(contenu: Blob) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    let annule = false;
    let fermer: (() => void) | undefined;
    ouvrirPdf(contenu).then(
      (ouvert) => {
        fermer = ouvert.fermer;
        if (annule) ouvert.fermer();
        else setPdf(ouvert.pdf);
      },
      (cause) => !annule && setErreur(messageErreur(cause)),
    );
    return () => {
      annule = true;
      fermer?.();
    };
  }, [contenu]);
  return { pdf, erreur };
}

export function ChampPage({ page, total, aller }: { page: number; total: number; aller: (page: number) => void }) {
  const [saisie, setSaisie] = useState(String(page));
  return (
    <form
      onSubmit={(evenement) => {
        evenement.preventDefault();
        const numero = Number(saisie);
        if (Number.isInteger(numero) && numero >= 1) aller(numero);
        else setSaisie(String(page));
      }}
    >
      <label>
        Page{' '}
        <input type="text" inputMode="numeric" value={saisie} onChange={(e) => setSaisie(e.target.value)} onFocus={(e) => e.target.select()} />
      </label>{' '}
      sur {total}
    </form>
  );
}

interface PropsPage {
  pdf: PDFDocumentProxy;
  page: number;
  zoom: number;
  annotations?: boolean;
  /** Défilement à retrouver à la première ouverture. */
  depart?: number;
  surDefilement?: (haut: number) => void;
}
export function PagePdf({ pdf, page, zoom, annotations = true, depart = 0, surDefilement }: PropsPage) {
  const cadre = useRef<HTMLDivElement>(null);
  const aRetrouver = useRef(depart);
  const [largeur, setLargeur] = useState(0);
  const [erreur, setErreur] = useState(false);

  useLayoutEffect(() => {
    const element = cadre.current!;
    const mesurer = () => setLargeur(Math.floor(element.clientWidth));
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);

  useEffect(() => {
    if (!largeur) return;
    let annule = false;
    let rendu: Rendu | undefined;
    // Dessinée à part, puis affichée d'un coup : la page précédente reste visible pendant le calcul.
    const canvas = window.document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Page ${page} du document. Son texte est disponible sous l'image.`);
    canvas.style.width = `${largeur * zoom}px`;
    void (async () => {
      try {
        rendu = await dessinerPage(pdf, page, canvas, largeur * zoom, annotations);
        if (annule) return rendu.annuler();
        await rendu.termine;
        if (annule) return;
        cadre.current?.replaceChildren(canvas);
        cadre.current?.scrollTo(0, aRetrouver.current);
        aRetrouver.current = 0;
        setErreur(false);
      } catch {
        if (!annule) setErreur(true);
      }
    })();
    return () => {
      annule = true;
      rendu?.annuler();
    };
  }, [pdf, page, zoom, annotations, largeur]);

  return (
    <>
      {erreur && <Message type="erreur">Cette page n'a pas pu être affichée.</Message>}
      <div ref={cadre} className="lecteur-feuille" onScroll={(e) => surDefilement?.(Math.round(e.currentTarget.scrollTop))} tabIndex={0} role="group" aria-label="Page du document" />
    </>
  );
}
