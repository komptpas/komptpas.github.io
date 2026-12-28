/** Seul point d'accès à pdf.js. Chargé uniquement quand un PDF est ouvert ou importé. */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { LignePdf, PagePdf } from './analyse';

export class ErreurPdf extends Error {}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let bibliotheque: Promise<PdfJs> | undefined;

function chargerBibliotheque(): Promise<PdfJs> {
  bibliotheque ??= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]).then(
    ([pdfjs, adresse]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = adresse.default;
      return pdfjs;
    },
    (cause: unknown) => {
      bibliotheque = undefined;
      throw cause;
    },
  );
  return bibliotheque;
}

/**
 * Ouvre un PDF considéré comme non fiable : aucun script du document n'est exécuté,
 * aucun formulaire dynamique n'est chargé et rien n'est demandé à un autre site.
 */
export async function ouvrirPdf(contenu: Blob): Promise<{ pdf: PDFDocumentProxy; fermer: () => void }> {
  const pdfjs = await chargerBibliotheque();
  const ressources = new URL('pdfjs/', document.baseURI).href;
  const tache = pdfjs.getDocument({
    data: new Uint8Array(await contenu.arrayBuffer()),
    cMapUrl: `${ressources}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ressources}standard_fonts/`,
    wasmUrl: `${ressources}wasm/`,
    useWasm: false,
    enableXfa: false,
    stopAtErrors: false,
    verbosity: 0,
  });
  try {
    return { pdf: await tache.promise, fermer: () => void tache.destroy() };
  } catch (cause) {
    void tache.destroy();
    const protege = cause instanceof Error && cause.name === 'PasswordException';
    throw new ErreurPdf(
      protege
        ? "Ce PDF est protégé par un mot de passe. Enregistre d'abord une copie sans mot de passe, puis importe-la."
        : "Ce PDF est endommagé ou n'a pas pu être lu. Vérifie que tu peux l'ouvrir avec un autre programme.",
      { cause },
    );
  }
}

export interface ResultatAnalyse {
  pages: PagePdf[];
  /** Pages que pdf.js n'a pas pu lire du tout. */
  illisibles: number[];
}

/** Lit le texte de toutes les pages. `suivi` reçoit le nombre de pages lues ; `signal` interrompt la lecture. */
export async function lireTexte(
  contenu: Blob,
  suivi: (lues: number, total: number) => void,
  signal: AbortSignal,
): Promise<ResultatAnalyse> {
  const { pdf, fermer } = await ouvrirPdf(contenu);
  try {
    const pages: PagePdf[] = [];
    const illisibles: number[] = [];
    for (let numero = 1; numero <= pdf.numPages; numero++) {
      signal.throwIfAborted();
      try {
        const page = await pdf.getPage(numero);
        pages.push({ lignes: reunirLignes((await page.getTextContent()).items) });
        page.cleanup();
      } catch {
        pages.push({ lignes: [] });
        illisibles.push(numero);
      }
      suivi(numero, pdf.numPages);
    }
    return { pages, illisibles };
  } finally {
    fermer();
  }
}

type Element = Awaited<ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['getTextContent']>>['items'][number];

function reunirLignes(elements: Element[]): LignePdf[] {
  const lignes: LignePdf[] = [];
  let texte = '';
  let hauteur = 0;
  const terminer = () => {
    if (texte.trim()) lignes.push({ texte: texte.trim(), hauteur });
    texte = '';
    hauteur = 0;
  };
  for (const element of elements) {
    if (!('str' in element)) continue;
    texte += element.str;
    if (element.str.trim()) hauteur = Math.max(hauteur, element.height);
    if (element.hasEOL) terminer();
  }
  terminer();
  return lignes;
}

export interface Rendu {
  termine: Promise<void>;
  annuler: () => void;
}

/** Dessine une page. `annotations` à false masque ce qui a été écrit par-dessus le document d'origine. */
export async function dessinerPage(
  pdf: PDFDocumentProxy,
  numero: number,
  canvas: HTMLCanvasElement,
  largeur: number,
  annotations: boolean,
): Promise<Rendu> {
  const [page, pdfjs] = await Promise.all([pdf.getPage(numero), chargerBibliotheque()]);
  const echelle = largeur / page.getViewport({ scale: 1 }).width;
  // Limite la taille du dessin : un fort zoom sur tablette ne doit pas saturer la mémoire.
  const densite = Math.min(window.devicePixelRatio || 1, 4096 / largeur, 2.5);
  const vue = page.getViewport({ scale: echelle * densite });
  canvas.width = Math.floor(vue.width);
  canvas.height = Math.floor(vue.height);
  const tache = page.render({
    canvas,
    viewport: vue,
    annotationMode: annotations ? pdfjs.AnnotationMode.ENABLE : pdfjs.AnnotationMode.DISABLE,
  });
  return { termine: tache.promise, annuler: () => tache.cancel() };
}
