import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { fermerBase, transaction, MAGASINS_PROFIL } from '../src/donnees/base';
import { appliquerOperations, type Operation } from '../src/donnees/depot';
import { creerProfil } from '../src/donnees/profils';
import { bureauLibre, creerElement, modeleDepuis, ouvrirDocument } from '../src/metier/bureau/contenu';
import { creerDessin } from '../src/metier/bureau/dessin';
import type { Journal } from '../src/metier/bureau/types';

/** Navigateur vierge : autre ordinateur, autre navigateur ou autre adresse web. */
export async function navigateurVierge() {
  await fermerBase();
  globalThis.indexedDB = new IDBFactory();
}

/** Contenu pseudo-aléatoire reproductible, qui dépasse plusieurs blocs de sauvegarde. */
export function documentFactice(taille: number, graine = 7) {
  const octets = new Uint8Array(taille);
  let x = graine;
  for (let i = 0; i < taille; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    octets[i] = x >> 16;
  }
  return octets;
}

/** Profil comportant au moins un enregistrement dans chaque magasin. */
export async function profilComplet(nom = 'Élève Test') {
  const profil = await creerProfil(nom);
  const operations: Operation[] = MAGASINS_PROFIL.filter((m) => m !== 'fichiers' && m !== 'parametres').flatMap(
    (magasin) =>
      [1, 2].map((n) => ({
        type: 'mettre' as const,
        magasin,
        valeur: { id: `${magasin}-${n}`, texte: `Donnée ${n} : 1 234,56 €`, details: { lignes: [n, null, 'é'] } },
      })),
  );
  operations.push({ type: 'mettre', magasin: 'parametres', valeur: { id: 'preferences', menuReduit: true } as { id: string } });
  // Travail réel du bureau : dessin, fiche, documents ouverts et modèle de journal.
  const libre = bureauLibre('feuilles-1', { papier: 'lignee', mode: 'page' });
  const f = libre.contenu.feuilles[0]!.id;
  const journal = creerElement('journal', f) as Journal;
  const dessin = creerDessin('surligneur', [{ x: 5, y: 9 }, { x: 80, y: 12 }], { epaisseur: 3, couleur: 'encre' }, f)!;
  libre.contenu.elements.push(journal, creerElement('fiche', f), dessin);
  libre.vue.documents = ouvrirDocument([], 'annexe:balance', { x: 5, y: 6 });
  operations.push(
    { type: 'mettre', magasin: 'notes', valeur: { id: 'feuilles-1', genre: 'feuilles', titre: 'Essais' } as { id: string } },
    { type: 'mettre', magasin: 'travaux', valeur: libre },
    { type: 'mettre', magasin: 'parametres', valeur: { id: 'modelesJournal', modeles: [modeleDepuis(journal, 'Le mien')] } as { id: string } },
  );
  await appliquerOperations(profil.id, operations);
  const pdf = documentFactice(2_500_000);
  await transaction(['fichiers'], 'readwrite', (tx) => {
    const fichiers = tx.objectStore('fichiers');
    fichiers.put({ profilId: profil.id, id: 'pdf-1', type: 'application/pdf', contenu: new Blob([pdf]) });
    fichiers.put({ profilId: profil.id, id: 'vide', type: 'text/plain', contenu: new Blob([]) });
  });
  return { profil, pdf };
}
