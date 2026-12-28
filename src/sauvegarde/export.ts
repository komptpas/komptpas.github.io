import { MAGASINS_PROFIL, plageProfil, resultat, transaction, type FichierStocke } from '../donnees/base';
import type { Profil } from '../donnees/profils';
import { VERSION_APPLICATION } from '../version';
import { chiffrerBloc, deriverCle, empreinte, nouveauxParametres, type Octets } from './chiffrement';
import { compter, ecrireContenu, enBlocs, type MagasinTexte } from './contenu';
import {
  ecrireEnteteBloc,
  ecrireFin,
  ecrirePrelude,
  lirePrelude,
  verifierIntegrite,
  VERSION_DONNEES,
  VERSION_FORMAT,
  type Entete,
} from './format';
import type { Valeur } from './migrations';

/** Crée la sauvegarde complète d'un profil, chiffrée si un mot de passe est fourni. */
export async function creerSauvegarde(profilId: string, motDePasse?: string): Promise<Blob> {
  const { profil, enregistrements, fichiers } = await photographier(profilId);

  const entete: Entete = {
    format: 'komptpas-sauvegarde',
    versionFormat: VERSION_FORMAT,
    versionDonnees: VERSION_DONNEES,
    versionApplication: VERSION_APPLICATION,
    creeLe: new Date().toISOString(),
    chiffrement: motDePasse === undefined ? null : nouveauxParametres(),
  };
  const cle = entete.chiffrement && (await deriverCle(motDePasse!, entete.chiffrement));
  const { morceaux, empreinteEntete } = await ecrirePrelude(entete);
  const parties: BlobPart[] = [...morceaux];
  const empreintes: Octets[] = [];

  const source = ecrireContenu(
    {
      nomProfil: profil.nom,
      profilCreeLe: profil.creeLe,
      versionApplication: VERSION_APPLICATION,
      versionDonnees: VERSION_DONNEES,
      compteurs: compter(enregistrements, fichiers),
    },
    enregistrements,
    fichiers,
  );
  for await (const { bloc, dernier } of enBlocs(source)) {
    const contenu =
      cle && entete.chiffrement
        ? await chiffrerBloc(cle, entete.chiffrement, empreinteEntete, empreintes.length, dernier, bloc)
        : bloc;
    const empreinteBloc = await empreinte(contenu);
    empreintes.push(empreinteBloc);
    // Un Blob par bloc laisse le navigateur déplacer les données hors de la mémoire vive.
    parties.push(...ecrireEnteteBloc(contenu.length, empreinteBloc), new Blob([contenu]));
  }
  parties.push(...(await ecrireFin(empreinteEntete, empreintes)));

  const sauvegarde = new Blob(parties, { type: 'application/octet-stream' });
  // Relecture avant de remettre le fichier à l'étudiant.
  await verifierIntegrite(sauvegarde, await lirePrelude(sauvegarde));
  return sauvegarde;
}

/** Lit tout le profil dans une seule transaction : l'image obtenue est cohérente. */
export function photographier(profilId: string) {
  return transaction(['profils', ...MAGASINS_PROFIL], 'readonly', async (tx) => {
    const profil = (await resultat(tx.objectStore('profils').get(profilId))) as Profil | undefined;
    if (!profil) throw new Error("Ce profil n'existe plus.");
    const enregistrements: { magasin: MagasinTexte; valeur: Valeur }[] = [];
    let fichiers: FichierStocke[] = [];
    for (const magasin of MAGASINS_PROFIL) {
      const contenu = await resultat(tx.objectStore(magasin).getAll(plageProfil(profilId)));
      if (magasin === 'fichiers') {
        fichiers = contenu as FichierStocke[];
        continue;
      }
      for (const { profilId: _profilId, ...valeur } of contenu) {
        enregistrements.push({ magasin, valeur: valeur as Valeur });
      }
    }
    return { profil, enregistrements, fichiers };
  });
}

export function nomFichierSauvegarde(nomProfil: string, date = new Date()) {
  const nom = nomProfil
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  const jour = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0'));
  return `komptpas-${nom || 'profil'}-${jour.join('-')}.komptpas`;
}
