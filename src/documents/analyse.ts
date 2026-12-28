/** Analyse du texte d'un PDF, sans IA : repère les chapitres et propose un découpage que l'utilisateur corrige. */
import type { EntreePlan } from '../donnees/modeles';

export interface LignePdf {
  texte: string;
  /** Hauteur des caractères : distingue un titre d'une simple énumération. */
  hauteur: number;
}
export interface PagePdf {
  lignes: LignePdf[];
}

const CHAPITRE = /^(chapitre|module|thème|leçon|partie)\s+(\d{1,2}|[ivx]{1,5})\b\s*[-–—:.]?\s*(.*)$/i;
const SECTION = /^\d{1,2}\s*[.)]\s*(?=\p{Lu})(.{3,110})$/u;
const TITRE_PLUS_GRAND = 1.12;

export const texteDePage = (page: PagePdf) =>
  page.lignes
    .map((ligne) => ligne.texte)
    .join('\n')
    .trim();

/** Une page presque vide de texte est probablement une image : son contenu n'a pas été lu. */
export const pagesSansTexte = (pages: PagePdf[]) =>
  pages.flatMap((page, i) => (texteDePage(page).replace(/\s/g, '').length < 15 ? [i + 1] : []));

export function proposerPlan(pages: PagePdf[]): EntreePlan[] {
  const corps = hauteurCourante(pages);
  const plan: EntreePlan[] = [];
  const vus = new Set<string>();
  const ajouter = (page: number, niveau: 1 | 2, titre: string, cle: string) => {
    if (vus.has(cle)) return;
    vus.add(cle);
    plan.push({ id: `p${plan.length + 1}`, page, niveau, titre: titre.slice(0, 200) });
  };
  let chapitre = '';
  pages.forEach(({ lignes }, rang) => {
    const chapitres = lignes.filter((ligne) => CHAPITRE.test(ligne.texte.trim()));
    // Plusieurs chapitres sur une même page : c'est une table des matières.
    if (chapitres.length >= 3) return;
    for (const ligne of lignes) {
      const texte = ligne.texte.replace(/\s+/g, ' ').trim();
      const debut = CHAPITRE.exec(texte);
      // « Chapitre 3 » cité au milieu d'une phrase n'est pas un titre.
      if (debut && (ligne.hauteur >= corps * TITRE_PLUS_GRAND || lignes.length <= 4)) {
        chapitre = `${debut[1]} ${debut[2]}`.toLowerCase();
        ajouter(rang + 1, 1, texte, chapitre);
      } else if (ligne.hauteur >= corps * TITRE_PLUS_GRAND && SECTION.test(texte)) {
        ajouter(rang + 1, 2, texte, `${chapitre}/${texte.toLowerCase()}`);
      }
    }
  });
  return plan;
}

/** Hauteur de caractère la plus fréquente du document : celle du texte courant. */
function hauteurCourante(pages: PagePdf[]) {
  const poids = new Map<number, number>();
  for (const { lignes } of pages) {
    for (const { texte, hauteur } of lignes) {
      const h = Math.round(hauteur * 2) / 2;
      poids.set(h, (poids.get(h) ?? 0) + texte.length);
    }
  }
  return [...poids].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

export function trierPlan(plan: EntreePlan[]): EntreePlan[] {
  return plan
    .map((entree, rang) => ({ entree, rang }))
    .sort((a, b) => a.entree.page - b.entree.page || a.rang - b.rang)
    .map(({ entree }) => entree);
}
