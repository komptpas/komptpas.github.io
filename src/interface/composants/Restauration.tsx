import { filtreFichier } from '../appareil';
import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { memoireOnglet } from '../../coordination/memoireOnglet';
import { TravailNonEnregistre, useSession } from '../../coordination/session';
import { avecVerrouRestauration } from '../../coordination/verrous';
import type { MagasinProfil } from '../../donnees/base';
import { LONGUEUR_NOM_MAX } from '../../donnees/profils';
import { ErreurSauvegarde } from '../../sauvegarde/erreurs';
import {
  appliquerRestauration,
  comparerAuProfil,
  ouvrirSauvegarde,
  preparerRestauration,
  type Ecarts,
  type RestaurationPrete,
  type SauvegardeOuverte,
} from '../../sauvegarde/restauration';
import { dateHeure, messageErreur } from '../texte';
import { Dialogue } from './Dialogue';
import { Message } from './Message';

const LIBELLES: Partial<Record<MagasinProfil, [string, string]>> = {
  documents: ['document', 'documents'],
  contenus: ['contenu de cours', 'contenus de cours'],
  tentatives: ['tentative', 'tentatives'],
  travaux: ['travail du bureau numérique', 'travaux du bureau numérique'],
  erreurs: ['erreur suivie', 'erreurs suivies'],
  notes: ['note', 'notes'],
};

const CLE_REFUS = 'refus-version';

type Etape =
  | { nom: 'choix' }
  | { nom: 'motDePasse'; sauvegarde: SauvegardeOuverte }
  | { nom: 'confirmation'; prete: RestaurationPrete };

/** Parcours d'import. Rien n'est écrit avant la confirmation de la dernière étape. */
export function Restauration({ fermer }: { fermer: () => void }) {
  const { profils, active, ouvrirProfil } = useSession();
  const naviguer = useNavigate();
  const id = useId();
  const [etape, setEtape] = useState<Etape>({ nom: 'choix' });
  const [motDePasse, setMotDePasse] = useState('');
  const [nom, setNom] = useState('');
  const [cible, setCible] = useState('');
  const [enCours, setEnCours] = useState('');
  const [erreur, setErreur] = useState('');
  const remplace = profils.find((profil) => profil.id === cible);

  const [ecarts, setEcarts] = useState<Ecarts>();
  const prete = etape.nom === 'confirmation' ? etape.prete : undefined;
  useEffect(() => {
    setEcarts(undefined);
    if (!prete || !cible) return;
    let annule = false;
    void (async () => {
      if (active?.profil.id === cible) await active.enregistreur.vider();
      const trouves = await comparerAuProfil(prete, cible);
      if (!annule) setEcarts(trouves);
    })().catch(() => {});
    return () => {
      annule = true;
    };
  }, [prete, cible, active]);

  const executer = async (message: string, action: () => Promise<void>) => {
    setErreur('');
    setEnCours(message);
    try {
      await action();
    } catch (cause) {
      setErreur(messageErreur(cause) + complementVersion(cause));
    }
    setEnCours('');
  };

  const preparer = async (sauvegarde: SauvegardeOuverte, secret?: string) => {
    const prete = await preparerRestauration(sauvegarde, secret);
    setNom(prete.nomProfil);
    setCible('');
    setMotDePasse('');
    setEtape({ nom: 'confirmation', prete });
  };

  const choisir = (fichier: File) =>
    executer('Vérification du fichier…', async () => {
      const sauvegarde = await ouvrirSauvegarde(fichier);
      if (sauvegarde.chiffree) setEtape({ nom: 'motDePasse', sauvegarde });
      else await preparer(sauvegarde);
    });

  const appliquer = (prete: RestaurationPrete) =>
    executer('Restauration en cours…', async () => {
      if (active && !(await active.enregistreur.vider())) throw new TravailNonEnregistre();
      const profil = await avecVerrouRestauration(() =>
        appliquerRestauration(prete, remplace ? { mode: 'remplacer', profilId: remplace.id } : { mode: 'nouveau', nom }),
      );
      await ouvrirProfil(profil);
      void naviguer('/');
    });

  return (
    <Dialogue titre="Restaurer une sauvegarde" fermer={() => !enCours && fermer()}>
      {etape.nom === 'choix' && (
        <div className="champ">
          <label htmlFor={`${id}-fichier`}>Fichier de sauvegarde (.komptpas)</label>
          <input
            id={`${id}-fichier`}
            type="file"
            accept={filtreFichier('.komptpas')}
            disabled={!!enCours}
            onChange={(evenement) => {
              const fichier = evenement.target.files?.[0];
              // Permet de choisir à nouveau le même fichier après une erreur.
              if (fichier) void choisir(fichier).finally(() => (evenement.target.value = ''));
            }}
          />
          <span className="aide-champ">Tes données actuelles ne changent pas tant que tu n'as pas confirmé.</span>
        </div>
      )}

      {etape.nom === 'motDePasse' && (
        <form
          id={`${id}-mdp-form`}
          className="formulaire"
          onSubmit={(evenement) => {
            evenement.preventDefault();
            void executer('Ouverture de la sauvegarde…', () => preparer(etape.sauvegarde, motDePasse));
          }}
        >
          <p>Cette sauvegarde du {dateHeure(etape.sauvegarde.prelude.entete.creeLe)} est protégée.</p>
          <div className="champ">
            <label htmlFor={`${id}-mdp`}>Mot de passe de la sauvegarde</label>
            <input
              id={`${id}-mdp`}
              type="password"
              autoComplete="off"
              autoFocus
              value={motDePasse}
              disabled={!!enCours}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
          </div>
        </form>
      )}

      {etape.nom === 'confirmation' && (
        <form
          id={`${id}-confirmation`}
          className="formulaire"
          onSubmit={(evenement) => {
            evenement.preventDefault();
            void appliquer(etape.prete);
          }}
        >
          <dl className="resume">
            <dt>Profil</dt>
            <dd>{etape.prete.nomProfil}</dd>
            <dt>Créée le</dt>
            <dd>{dateHeure(etape.prete.creeLe)}</dd>
            <dt>Version du site</dt>
            <dd>{etape.prete.versionApplication}</dd>
            <dt>Contenu</dt>
            <dd>{resumer(etape.prete)}</dd>
          </dl>
          {profils.length > 0 && (
            <div className="champ">
              <label htmlFor={`${id}-cible`}>Où restaurer ces données ?</label>
              <select id={`${id}-cible`} value={cible} disabled={!!enCours} onChange={(e) => setCible(e.target.value)}>
                <option value="">Dans un nouveau profil</option>
                {profils.map((profil) => (
                  <option key={profil.id} value={profil.id}>
                    À la place du profil {profil.nom}
                  </option>
                ))}
              </select>
            </div>
          )}
          {remplace ? (
            <Message type="attention">
              Toutes les données actuelles du profil {remplace.nom} seront effacées et remplacées par celles de la sauvegarde.
              Tu ne pourras pas les récupérer, sauf si tu les as déjà exportées.
              {ecarts && ecarts.absents + ecarts.plusRecents + ecarts.documentsAbsents > 0 && (
                <p>
                  <strong>Ce profil contient du travail qui n'est pas dans la sauvegarde :</strong> {perdus(ecarts)}. Pour garder les deux, choisis plutôt « Dans un nouveau profil ».
                </p>
              )}
            </Message>
          ) : (
            <div className="champ">
              <label htmlFor={`${id}-nom`}>Nom du profil restauré</label>
              <input
                id={`${id}-nom`}
                type="text"
                maxLength={LONGUEUR_NOM_MAX}
                value={nom}
                disabled={!!enCours}
                onChange={(e) => setNom(e.target.value)}
              />
            </div>
          )}
        </form>
      )}

      {erreur && <Message type="erreur">{erreur}</Message>}
      {enCours && <p role="status">{enCours}</p>}

      <div className="actions fin">
        <button className="bouton" disabled={!!enCours} onClick={fermer}>
          Annuler
        </button>
        {etape.nom === 'motDePasse' && (
          <button className="bouton principal" form={`${id}-mdp-form`} disabled={!!enCours || !motDePasse}>
            Ouvrir la sauvegarde
          </button>
        )}
        {etape.nom === 'confirmation' && (
          <button className="bouton principal" form={`${id}-confirmation`} disabled={!!enCours}>
            {remplace ? `Remplacer le profil ${remplace.nom}` : 'Restaurer dans un nouveau profil'}
          </button>
        )}
      </div>
    </Dialogue>
  );
}

function perdus({ absents, plusRecents, documentsAbsents }: Ecarts) {
  const phrase = (n: number, un: string, plusieurs: string) => (n > 0 ? [`${n} ${n > 1 ? plusieurs : un}`] : []);
  return [
    ...phrase(absents, 'essai ou note en plus', 'essais ou notes en plus'),
    ...phrase(plusRecents, 'essai ou note plus récent', 'essais ou notes plus récents'),
    ...phrase(documentsAbsents, 'document ou cours en plus', 'documents ou cours en plus'),
  ].join(', ');
}

function resumer({ compteurs }: RestaurationPrete) {
  const elements = (Object.keys(LIBELLES) as MagasinProfil[])
    .filter((magasin) => compteurs[magasin] > 0)
    .map((magasin) => `${compteurs[magasin]} ${LIBELLES[magasin]![compteurs[magasin] > 1 ? 1 : 0]}`);
  return elements.length > 0 ? elements.join(', ') : 'Réglages du profil uniquement';
}

/** Après un rechargement du site, recharger encore ne sert à rien : on le dit clairement. */
function complementVersion(erreur: unknown) {
  if (!(erreur instanceof ErreurSauvegarde) || erreur.code !== 'versionRecente') return '';
  const chargement = String(performance.timeOrigin);
  const precedent = memoireOnglet.lire(CLE_REFUS);
  if (precedent === null) memoireOnglet.ecrire(CLE_REFUS, chargement);
  return precedent !== null && precedent !== chargement
    ? " Tu as déjà rechargé le site : une mise à jour de KOMPT'PAS est nécessaire avant de pouvoir importer ce fichier."
    : '';
}
