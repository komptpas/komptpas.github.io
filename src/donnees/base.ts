/**
 * Accès bas niveau à IndexedDB : ouverture, schéma versionné et transactions.
 * Aucun autre fichier ne doit appeler `indexedDB` directement.
 */

export const NOM_BASE = 'komptpas';

/** À augmenter à chaque changement de schéma, avec une étape dans `mettreAJourSchema`. */
export const VERSION_BASE = 1;

/**
 * Magasins propres à un profil. Chaque enregistrement a pour clé [profilId, id] :
 * les données de deux profils ne peuvent donc pas se mélanger.
 * La sauvegarde complète parcourt cette liste : un magasin ajouté ici est exporté d'office.
 */
export const MAGASINS_PROFIL = [
  'parametres',
  'documents',
  'fichiers',
  'contenus',
  'exercices',
  'tentatives',
  'travaux',
  'corrections',
  'erreurs',
  'autoevaluations',
  'listes',
  'historique',
  'notes',
] as const;

export type MagasinProfil = (typeof MAGASINS_PROFIL)[number];
export type Magasin = MagasinProfil | 'profils' | 'meta';

/** Contenu sérialisable en JSON. Les données binaires vont uniquement dans « fichiers ». */
export interface Enregistrement {
  profilId: string;
  id: string;
}

export interface FichierStocke extends Enregistrement {
  type: string;
  contenu: Blob;
}

let connexion: Promise<IDBDatabase> | null = null;

function mettreAJourSchema(base: IDBDatabase, ancienneVersion: number) {
  if (ancienneVersion < 1) {
    base.createObjectStore('meta', { keyPath: 'id' });
    base.createObjectStore('profils', { keyPath: 'id' });
    for (const nom of MAGASINS_PROFIL) {
      base.createObjectStore(nom, { keyPath: ['profilId', 'id'] });
    }
  }
}

export function ouvrirBase(): Promise<IDBDatabase> {
  connexion ??= new Promise<IDBDatabase>((resoudre, rejeter) => {
    const demande = indexedDB.open(NOM_BASE, VERSION_BASE);
    demande.onupgradeneeded = (evenement) => mettreAJourSchema(demande.result, evenement.oldVersion);
    demande.onerror = () => rejeter(demande.error);
    demande.onsuccess = () => {
      const base = demande.result;
      // Un autre onglet installe une version plus récente : on lui laisse la place.
      base.onversionchange = () => {
        base.close();
        connexion = null;
      };
      base.onclose = () => {
        connexion = null;
      };
      resoudre(base);
    };
  }).catch((erreur: unknown) => {
    connexion = null;
    throw erreur;
  });
  return connexion;
}

/** Ferme la connexion. Utile aux tests pour simuler la fermeture du navigateur. */
export async function fermerBase() {
  const base = await connexion;
  base?.close();
  connexion = null;
}

export function resultat<T>(demande: IDBRequest<T>): Promise<T> {
  return new Promise((resoudre, rejeter) => {
    demande.onsuccess = () => resoudre(demande.result);
    demande.onerror = () => rejeter(demande.error);
  });
}

/**
 * Exécute `action` dans une transaction. La promesse aboutit uniquement quand le navigateur
 * confirme l'écriture ; à la moindre erreur, rien n'est modifié.
 * `action` ne doit attendre que des requêtes IndexedDB, sinon la transaction se ferme.
 */
export async function transaction<T>(
  magasins: readonly Magasin[],
  mode: 'readonly' | 'readwrite',
  action: (tx: IDBTransaction) => T | Promise<T>,
): Promise<T> {
  const base = await ouvrirBase();
  const tx = base.transaction([...magasins], mode, { durability: mode === 'readwrite' ? 'strict' : 'default' });
  const fin = new Promise<void>((resoudre, rejeter) => {
    tx.oncomplete = () => resoudre();
    tx.onabort = () => rejeter(tx.error ?? new DOMException('Transaction annulée', 'AbortError'));
  });
  fin.catch(() => {});
  let valeur: T;
  try {
    valeur = await action(tx);
  } catch (erreur) {
    try {
      tx.abort();
    } catch {
      // La transaction était déjà terminée ou annulée.
    }
    throw erreur;
  }
  await fin;
  return valeur;
}

/** Plage couvrant tous les enregistrements d'un profil (un tableau est supérieur à tout texte). */
export function plageProfil(profilId: string) {
  return IDBKeyRange.bound([profilId], [profilId, []]);
}
