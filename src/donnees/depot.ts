import { plageProfil, resultat, transaction, type Enregistrement, type MagasinProfil } from './base';
import type { Profil } from './profils';

/** Une écriture ou une suppression dans les données d'un profil. */
export type Operation =
  | { type: 'mettre'; magasin: MagasinProfil; valeur: { id: string } }
  | { type: 'supprimer'; magasin: MagasinProfil; id: string };

export class ProfilIndisponible extends Error {
  constructor() {
    super("Ce profil n'existe plus ou a été remplacé.");
    this.name = 'ProfilIndisponible';
  }
}

export function lire<T extends { id: string }>(
  magasin: MagasinProfil,
  profilId: string,
  id: string,
): Promise<(T & Enregistrement) | undefined> {
  return transaction([magasin], 'readonly', (tx) => resultat(tx.objectStore(magasin).get([profilId, id])));
}

export function lister<T extends { id: string }>(
  magasin: MagasinProfil,
  profilId: string,
): Promise<(T & Enregistrement)[]> {
  return transaction([magasin], 'readonly', (tx) => resultat(tx.objectStore(magasin).getAll(plageProfil(profilId))));
}

/**
 * Applique toutes les opérations ou aucune.
 * Refuse d'écrire dans un profil supprimé ou remplacé entre-temps par un autre onglet.
 */
export function appliquerOperations(profilId: string, operations: readonly Operation[]): Promise<void> {
  const magasins = new Set<MagasinProfil>(operations.map((operation) => operation.magasin));
  magasins.add('parametres');
  return transaction(['profils', ...magasins], 'readwrite', async (tx) => {
    const profil = (await resultat(tx.objectStore('profils').get(profilId))) as Profil | undefined;
    if (profil?.etat !== 'actif') throw new ProfilIndisponible();
    for (const operation of operations) {
      const magasin = tx.objectStore(operation.magasin);
      if (operation.type === 'mettre') magasin.put({ ...operation.valeur, profilId });
      else magasin.delete([profilId, operation.id]);
    }
    // Les simples réglages ne comptent pas comme du travail à sauvegarder à l'extérieur.
    if (operations.some((operation) => operation.magasin !== 'parametres')) {
      tx.objectStore('parametres').put({ profilId, id: 'modification', le: new Date().toISOString() });
    }
  });
}
