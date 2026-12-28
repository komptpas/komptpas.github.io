/** Import et gestion des documents d'un profil. Ils restent dans ce navigateur : rien n'est envoyé. */
import { texteDePage, pagesSansTexte, proposerPlan } from '../documents/analyse';
import { ErreurPdf, lireTexte } from '../documents/pdf';
import { resultat, transaction, type FichierStocke } from '../donnees/base';
import { appliquerOperations, lire, lister, ProfilIndisponible } from '../donnees/depot';
import type { DocumentImporte } from '../donnees/modeles';
import type { Profil } from '../donnees/profils';

export const TAILLE_DOCUMENT_MAX = 300 * 1024 * 1024;
const cleTexte = (id: string) => `texte:${id}`;

export type Suivi = (message: string, avancement?: { fait: number; total: number }) => void;

export class DocumentDejaImporte extends Error {
  constructor(readonly document: DocumentImporte) {
    super(`Ce document est déjà importé sous le nom « ${document.nom} ».`);
  }
}

export const listerDocuments = async (profilId: string) =>
  (await lister<DocumentImporte>('documents', profilId)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

export const lireDocument = (profilId: string, id: string) => lire<DocumentImporte>('documents', profilId, id);

const lireFichier = (profilId: string, id: string) =>
  transaction(['fichiers'], 'readonly', (tx) =>
    resultat<FichierStocke | undefined>(tx.objectStore('fichiers').get([profilId, id])),
  );

export const lireContenuDocument = async (profilId: string, id: string) => (await lireFichier(profilId, id))?.contenu;

export async function lireTexteDocument(profilId: string, id: string): Promise<string[]> {
  const fichier = await lireFichier(profilId, cleTexte(id));
  return fichier ? (JSON.parse(await fichier.contenu.text()) as string[]) : [];
}

/** Vérifie et analyse le fichier, puis enregistre le document, son contenu et son texte en une seule opération. */
export async function importerDocument(
  profilId: string,
  fichier: File,
  infos: Pick<DocumentImporte, 'type' | 'niveau'>,
  suivi: Suivi,
  signal: AbortSignal,
  analyser: typeof lireTexte = lireTexte,
): Promise<DocumentImporte> {
  if (fichier.size > TAILLE_DOCUMENT_MAX) throw new ErreurPdf('Ce fichier dépasse 300 Mo. Découpe-le en plusieurs PDF.');
  const debut = new TextDecoder('latin1').decode(await fichier.slice(0, 1024).arrayBuffer());
  if (!debut.includes('%PDF-')) throw new ErreurPdf("Ce fichier n'est pas un PDF.");

  suivi('Vérification du fichier…');
  const empreinte = await calculerEmpreinte(fichier);
  const present = (await listerDocuments(profilId)).find((d) => d.empreinte === empreinte);
  if (present) throw new DocumentDejaImporte(present);

  const { pages, illisibles } = await analyser(
    fichier,
    (fait, total) => suivi(`Lecture de la page ${fait} sur ${total}…`, { fait, total }),
    signal,
  );
  signal.throwIfAborted();
  suivi('Enregistrement…');
  const document: DocumentImporte = {
    id: crypto.randomUUID(),
    nom: fichier.name.replace(/\.pdf$/i, '').normalize('NFC').trim().slice(0, 200) || 'Document sans nom',
    ...infos,
    taille: fichier.size,
    nbPages: pages.length,
    empreinte,
    importeLe: new Date().toISOString(),
    pagesSansTexte: [...new Set([...pagesSansTexte(pages), ...illisibles])].sort((a, b) => a - b),
    plan: proposerPlan(pages),
    planVerifie: false,
  };
  const texte = new Blob([JSON.stringify(pages.map(texteDePage))], { type: 'application/json' });
  await transaction(['profils', 'documents', 'fichiers', 'parametres'], 'readwrite', async (tx) => {
    const profil = (await resultat(tx.objectStore('profils').get(profilId))) as Profil | undefined;
    if (profil?.etat !== 'actif') throw new ProfilIndisponible();
    tx.objectStore('documents').put({ ...document, profilId });
    const fichiers = tx.objectStore('fichiers');
    fichiers.put({ profilId, id: document.id, type: 'application/pdf', contenu: new Blob([fichier], { type: 'application/pdf' }) });
    fichiers.put({ profilId, id: cleTexte(document.id), type: 'application/json', contenu: texte });
    tx.objectStore('parametres').put({ profilId, id: 'modification', le: document.importeLe });
  });
  return document;
}

/**
 * Modifie seulement les champs indiqués, à partir de la fiche actuelle : deux onglets ne s'écrasent pas,
 * et un document supprimé entre-temps ne réapparaît pas.
 */
export function modifierDocument(profilId: string, id: string, changements: Partial<DocumentImporte>): Promise<DocumentImporte | undefined> {
  return transaction(['documents', 'parametres'], 'readwrite', async (tx) => {
    const magasin = tx.objectStore('documents');
    const actuel = (await resultat(magasin.get([profilId, id]))) as DocumentImporte | undefined;
    if (!actuel) return undefined;
    const modifie = { ...actuel, ...changements };
    magasin.put(modifie);
    // Tourner une page n'est pas un travail à sauvegarder à l'extérieur.
    if (Object.keys(changements).some((champ) => champ !== 'dernierePage')) {
      tx.objectStore('parametres').put({ profilId, id: 'modification', le: new Date().toISOString() });
    }
    return modifie;
  });
}

export const supprimerDocument =(profilId: string, id: string) =>
  appliquerOperations(profilId, [
    { type: 'supprimer', magasin: 'documents', id },
    { type: 'supprimer', magasin: 'fichiers', id },
    { type: 'supprimer', magasin: 'fichiers', id: cleTexte(id) },
  ]);

async function calculerEmpreinte(fichier: Blob) {
  const octets = new Uint8Array(await crypto.subtle.digest('SHA-256', await fichier.arrayBuffer()));
  return [...octets].map((octet) => octet.toString(16).padStart(2, '0')).join('');
}
