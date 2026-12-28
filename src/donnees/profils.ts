import { MAGASINS_PROFIL, plageProfil, resultat, transaction } from './base';

/**
 * - `actif` : profil normal, visible.
 * - `preparation` : restauration en cours d'écriture, jamais visible.
 * - `remplace` : ancien profil gardé jusqu'à la vérification finale d'une restauration.
 */
export interface Profil {
  id: string;
  nom: string;
  etat: 'actif' | 'preparation' | 'remplace';
  creeLe: string;
}

export const LONGUEUR_NOM_MAX = 40;

export function nettoyerNom(nom: string) {
  return nom.trim().replace(/\s+/g, ' ').slice(0, LONGUEUR_NOM_MAX);
}

export async function listerProfils(): Promise<Profil[]> {
  const profils = await transaction(['profils'], 'readonly', (tx) =>
    resultat(tx.objectStore('profils').getAll() as IDBRequest<Profil[]>),
  );
  return profils.filter((profil) => profil.etat === 'actif').sort((a, b) => a.creeLe.localeCompare(b.creeLe) || a.nom.localeCompare(b.nom));
}

export async function creerProfil(nomSaisi: string): Promise<Profil> {
  const nom = nettoyerNom(nomSaisi);
  if (!nom) throw new Error('Indique un prénom ou un nom.');
  const profil: Profil = { id: crypto.randomUUID(), nom, etat: 'actif', creeLe: new Date().toISOString() };
  await transaction(['profils'], 'readwrite', (tx) => {
    tx.objectStore('profils').add(profil);
  });
  return profil;
}

export async function renommerProfil(id: string, nomSaisi: string): Promise<Profil> {
  const nom = nettoyerNom(nomSaisi);
  if (!nom) throw new Error('Indique un prénom ou un nom.');
  return transaction(['profils'], 'readwrite', async (tx) => {
    const magasin = tx.objectStore('profils');
    const profil = (await resultat(magasin.get(id))) as Profil | undefined;
    if (!profil) throw new Error("Ce profil n'existe plus.");
    const modifie = { ...profil, nom };
    magasin.put(modifie);
    return modifie;
  });
}

/** Supprime le profil et toutes ses données en une seule opération. */
export function supprimerProfil(id: string): Promise<void> {
  return transaction(['profils', ...MAGASINS_PROFIL], 'readwrite', (tx) => {
    for (const magasin of MAGASINS_PROFIL) tx.objectStore(magasin).delete(plageProfil(id));
    tx.objectStore('profils').delete(id);
  });
}

export function memoriserProfilActif(id: string): Promise<void> {
  return transaction(['meta'], 'readwrite', (tx) => {
    tx.objectStore('meta').put({ id: 'profilActif', valeur: id });
  });
}

export async function lireProfilActif(): Promise<string | undefined> {
  const meta = await transaction(['meta'], 'readonly', (tx) =>
    resultat(tx.objectStore('meta').get('profilActif') as IDBRequest<{ valeur: string } | undefined>),
  );
  return meta?.valeur;
}

/**
 * Efface les restes d'une restauration interrompue (navigateur fermé, panne).
 * Un profil « remplace » n'existe qu'après la bascule vers une copie déjà vérifiée.
 */
export async function nettoyerIncomplets(): Promise<number> {
  const profils = await transaction(['profils'], 'readonly', (tx) =>
    resultat(tx.objectStore('profils').getAll() as IDBRequest<Profil[]>),
  );
  const incomplets = profils.filter((profil) => profil.etat !== 'actif');
  for (const profil of incomplets) await supprimerProfil(profil.id);
  return incomplets.length;
}
