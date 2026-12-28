/** Feuilles libres : un bureau sans énoncé ni correction, rangé dans « Notes et brouillons ». */
import { lire, type Operation } from '../donnees/depot';
import type { Activite, ModelesJournal, Note } from '../donnees/modeles';
import { bureauLibre } from '../metier/bureau/contenu';
import type { ModeleJournal, ReglagesBureau, TravailBureau } from '../metier/bureau/types';
import type { Enregistreur } from './enregistreur';

export const titreNote = (note: Note) => note.titre.trim() || (note.genre === 'feuilles' ? 'Feuilles sans titre' : 'Note sans titre');
export const cheminNote = (note: Note) => (note.genre === 'feuilles' ? `/bureau/libre/${note.id}` : `/notes/${note.id}`);

export async function creerFeuillesLibres(enregistreur: Enregistreur, reglages: ReglagesBureau): Promise<string> {
  const le = new Date().toISOString();
  const note: Note = { id: crypto.randomUUID(), genre: 'feuilles', titre: '', texte: '', creeLe: le, modifieLe: le };
  enregistreur.programmer({ type: 'mettre', magasin: 'notes', valeur: note }, { type: 'mettre', magasin: 'travaux', valeur: bureauLibre(note.id, reglages) });
  if (!(await enregistreur.vider())) throw new Error("Les feuilles n'ont pas pu être créées, car l'enregistrement a échoué. Réessaie.");
  return note.id;
}

export async function chargerFeuillesLibres(profilId: string, id: string) {
  const [note, travail] = await Promise.all([lire<Note>('notes', profilId, id), lire<TravailBureau>('travaux', profilId, id)]);
  return note?.genre === 'feuilles' && travail?.contenu ? { note, travail } : null;
}

export const activiteFeuilles = (note: Note): Operation => ({
  type: 'mettre',
  magasin: 'parametres',
  valeur: { id: 'activite', type: 'note', cibleId: note.id, titre: titreNote(note), chemin: cheminNote(note), le: new Date().toISOString() } as Activite,
});

/** Supprime une note ou des feuilles libres, avec leur contenu. */
export async function supprimerNote(enregistreur: Enregistreur, profilId: string, note: Note) {
  const activite = await lire<Activite>('parametres', profilId, 'activite');
  enregistreur.programmer(
    { type: 'supprimer', magasin: 'notes', id: note.id },
    ...(note.genre === 'feuilles' ? [{ type: 'supprimer', magasin: 'travaux', id: note.id } as Operation] : []),
    ...(activite?.cibleId === note.id ? [{ type: 'supprimer', magasin: 'parametres', id: 'activite' } as Operation] : []),
  );
  if (!(await enregistreur.vider())) throw new Error("La suppression n'a pas pu être enregistrée. Réessaie.");
}

/* ---------- Modèles de journaux ---------- */

export const lireModeles = async (profilId: string) => (await lire<ModelesJournal>('parametres', profilId, 'modelesJournal'))?.modeles ?? [];

export const enregistrerModeles = (enregistreur: Enregistreur, modeles: ModeleJournal[]) =>
  enregistreur.programmer({ type: 'mettre', magasin: 'parametres', valeur: { id: 'modelesJournal', modeles } as ModelesJournal });
