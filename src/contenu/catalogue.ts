import { NIVEAUX, type Chapitre, type CompteDeCours, type Matiere, type Paquet, type Source } from './types';

export interface Catalogue {
  matieres: Matiere[];
  sources: Map<string, Source>;
  comptes: CompteDeCours[];
}

/**
 * Réunit le contenu publié et les fichiers privés. Un même identifiant de matière ou de chapitre
 * désigne le même élément : les notions et exercices de chaque fichier s'y ajoutent, sans doublon.
 */
export function assembler(paquets: Paquet[]): Catalogue {
  const matieres = new Map<string, Matiere>();
  const sources = new Map<string, Source>();
  const comptes = new Map<string, CompteDeCours>();
  for (const paquet of paquets) {
    for (const source of paquet.sources) if (!sources.has(source.id)) sources.set(source.id, source);
    for (const compte of paquet.comptes) if (!comptes.has(compte.numero)) comptes.set(compte.numero, compte);
    for (const matiere of paquet.matieres) {
      const existante = matieres.get(matiere.id);
      if (existante) {
        existante.chapitres = reunirChapitres(existante.chapitres, matiere.chapitres);
        existante.examens = sansDoublon([...(existante.examens ?? []), ...(matiere.examens ?? [])]);
      } else matieres.set(matiere.id, { ...matiere, chapitres: reunirChapitres([], matiere.chapitres) });
    }
  }
  return {
    matieres: [...matieres.values()].sort(
      (a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.titre.localeCompare(b.titre, 'fr'),
    ),
    sources,
    comptes: [...comptes.values()].sort((a, b) => (a.numero < b.numero ? -1 : 1)),
  };
}

function reunirChapitres(existants: Chapitre[], ajouts: Chapitre[]): Chapitre[] {
  const chapitres = new Map(existants.map((chapitre) => [chapitre.id, chapitre]));
  for (const ajout of ajouts) {
    const present = chapitres.get(ajout.id);
    chapitres.set(
      ajout.id,
      present
        ? {
            ...ajout,
            ...present,
            pages: present.pages ?? ajout.pages,
            resume: present.resume ?? ajout.resume,
            notions: sansDoublon([...present.notions, ...ajout.notions]),
            exercices: sansDoublon([...present.exercices, ...ajout.exercices]),
          }
        : ajout,
    );
  }
  return [...chapitres.values()].sort((a, b) => a.numero - b.numero);
}

function sansDoublon<T extends { id: string }>(elements: T[]): T[] {
  return [...new Map(elements.map((element) => [element.id, element])).values()];
}
