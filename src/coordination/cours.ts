/** Contenus de cours disponibles pour un profil : ceux du site et ses fichiers privés. */
import { assembler } from '../contenu/catalogue';
import type { Paquet, Source } from '../contenu/types';
import { ErreurContenu, lirePaquet, validerPaquet } from '../contenu/validation';
import { appliquerOperations, lister } from '../donnees/depot';
import type { DocumentImporte, PaquetImporte } from '../donnees/modeles';

const TAILLE_MAX = 50 * 1024 * 1024;
const clePaquet = (id: string) => `paquet:${id}`;

let publie: Promise<Paquet> | undefined;
export function chargerContenuPublie(): Promise<Paquet> {
  publie ??= import('../contenus/komptpas-b1.json').then((module) => validerPaquet(module.default));
  return publie;
}

export const listerPaquets = async (profilId: string) =>
  (await lister<PaquetImporte>('contenus', profilId)).filter((contenu) => contenu.type === 'paquet');

/** Un fichier privé devenu illisible n'empêche jamais d'ouvrir les autres cours. */
export async function chargerCatalogue(profilId: string) {
  const [base, importes] = await Promise.all([chargerContenuPublie(), listerPaquets(profilId)]);
  const valides: Paquet[] = [];
  const illisibles: string[] = [];
  for (const { paquet } of importes) {
    try {
      valides.push(validerPaquet(paquet));
    } catch {
      illisibles.push(paquet.titre);
    }
  }
  return { ...assembler([base, ...valides]), illisibles };
}

export async function ouvrirFichierCours(profilId: string, fichier: File) {
  if (fichier.size > TAILLE_MAX) throw new ErreurContenu("Ce fichier est trop volumineux pour être un fichier de cours KOMPT'PAS.");
  const paquet = lirePaquet(await fichier.text());
  if (paquet.id === (await chargerContenuPublie()).id) {
    throw new ErreurContenu("Ce contenu est déjà fourni avec le site : il n'y a rien à importer.");
  }
  const existant = (await listerPaquets(profilId)).find((p) => p.paquet.id === paquet.id);
  return { paquet, existant: existant?.paquet };
}

export const installerPaquet = (profilId: string, paquet: Paquet) =>
  appliquerOperations(profilId, [
    {
      type: 'mettre',
      magasin: 'contenus',
      valeur: { id: clePaquet(paquet.id), type: 'paquet', importeLe: new Date().toISOString(), paquet } as { id: string },
    },
  ]);

export const retirerPaquet = (profilId: string, id: string) =>
  appliquerOperations(profilId, [{ type: 'supprimer', magasin: 'contenus', id: clePaquet(id) }]);

/** Document importé qui correspond à une source : choix de l'utilisateur d'abord, sinon même fichier exactement. */
export const documentDeSource = (documents: DocumentImporte[], source: Source | undefined) =>
  source &&
  (documents.find((d) => d.sourceId === source.id) ??
    documents.find((d) => d.sourceId === undefined && d.empreinte === source.empreinte));
