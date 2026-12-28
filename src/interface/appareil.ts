/** Ce qui change d'un appareil à l'autre. Lu à l'usage, jamais au chargement. */
export const estMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Safari, et tous les navigateurs de l'iPhone et de l'iPad, qui utilisent son moteur. */
export const estSafari = () => /^Apple/.test(navigator.vendor ?? '');

/**
 * Safari et l'iPad peuvent griser un fichier dont ils ne connaissent pas l'extension.
 * On n'y filtre donc pas la liste : le contenu est de toute façon contrôlé à l'ouverture.
 */
export const filtreFichier = (extension: string) => (estMac() ? undefined : extension);

/** La touche des commandes : Cmd sur Mac, où Ctrl sert à l'édition du texte, et Ctrl ailleurs. */
export const toucheCommande = (e: { ctrlKey: boolean; metaKey: boolean }) => (estMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

/**
 * Agrandissement demandé par la molette. Le pincement d'un pavé tactile envoie beaucoup de
 * petits mouvements : le zoom suit leur ampleur au lieu d'avancer d'un cran à chaque fois.
 */
export const facteurMolette = (deltaY: number, mode: number) => Math.exp(-Math.min(Math.max(mode === 0 ? deltaY : deltaY * 10, -10), 10) * 0.0095);
