import { useId, useState } from 'react';
import { TravailNonEnregistre, useProfil } from '../../coordination/session';
import type { SuiviSauvegarde } from '../../donnees/modeles';
import { creerSauvegarde, nomFichierSauvegarde } from '../../sauvegarde/export';
import { LONGUEUR_MIN, robustesse } from '../../sauvegarde/motDePasse';
import { messageErreur, taille } from '../texte';
import { Dialogue } from './Dialogue';
import { Message } from './Message';

export function Export({ fermer }: { fermer: () => void }) {
  const { profil, enregistreur } = useProfil();
  const id = useId();
  const [chiffree, setChiffree] = useState(true);
  const [motDePasse, setMotDePasse] = useState('');
  const [copie, setCopie] = useState('');
  const [visible, setVisible] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const [fichier, setFichier] = useState<{ nom: string; octets: number }>();
  const force = robustesse(motDePasse);

  const exporter = async () => {
    if (chiffree && force === 'tropCourt') return setErreur(`Choisis un mot de passe d'au moins ${LONGUEUR_MIN} caractères.`);
    if (chiffree && motDePasse !== copie) return setErreur('Les deux mots de passe sont différents.');
    setErreur('');
    setEnCours(true);
    try {
      if (!(await enregistreur.vider())) throw new TravailNonEnregistre();
      const sauvegarde = await creerSauvegarde(profil.id, chiffree ? motDePasse : undefined);
      const nom = nomFichierSauvegarde(profil.nom);
      telecharger(sauvegarde, nom);
      const suivi: SuiviSauvegarde = { id: 'sauvegarde', derniereLe: new Date().toISOString(), chiffree };
      enregistreur.programmer({ type: 'mettre', magasin: 'parametres', valeur: suivi });
      await enregistreur.vider();
      setFichier({ nom, octets: sauvegarde.size });
    } catch (cause) {
      setErreur(messageErreur(cause));
    }
    setEnCours(false);
  };

  if (fichier) {
    return (
      <Dialogue titre="Sauvegarde créée" fermer={fermer}>
        <Message type="reussite">
          <strong>{fichier.nom}</strong> ({taille(fichier.octets)}) a été envoyé vers tes téléchargements.
        </Message>
        <p>Vérifie qu'il s'y trouve, puis copie-le sur une clé USB ou un disque externe.</p>
        <div className="actions fin">
          <button className="bouton principal" autoFocus onClick={fermer}>
            Terminer
          </button>
        </div>
      </Dialogue>
    );
  }

  return (
    <Dialogue titre={`Sauvegarder le profil ${profil.nom}`} fermer={() => !enCours && fermer()}>
      <form
        className="formulaire"
        onSubmit={(evenement) => {
          evenement.preventDefault();
          void exporter();
        }}
      >
        <fieldset disabled={enCours}>
          <legend>Protection du fichier</legend>
          <label className="option">
            <input type="radio" name={id} checked={chiffree} onChange={() => setChiffree(true)} />
            <span>
              Protéger par un mot de passe
              <small>Le contenu est illisible sans ce mot de passe.</small>
            </span>
          </label>
          <label className="option">
            <input type="radio" name={id} checked={!chiffree} onChange={() => setChiffree(false)} />
            <span>
              Ne pas protéger
              <small>Le fichier s'ouvre sans mot de passe.</small>
            </span>
          </label>
        </fieldset>

        {chiffree ? (
          <>
            <div className="champ">
              <label htmlFor={`${id}-mdp`}>Mot de passe</label>
              <input
                id={`${id}-mdp`}
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                value={motDePasse}
                disabled={enCours}
                aria-describedby={`${id}-force`}
                onChange={(e) => setMotDePasse(e.target.value)}
              />
              <span id={`${id}-force`} className="aide-champ" role="status">
                {motDePasse === '' && `Au moins ${LONGUEUR_MIN} caractères. Une phrase de plusieurs mots convient bien.`}
                {motDePasse !== '' && force === 'tropCourt' && `Trop court : il faut au moins ${LONGUEUR_MIN} caractères.`}
                {force === 'faible' && 'Mot de passe faible : allonge-le pour mieux protéger ton fichier.'}
                {force === 'correct' && 'Bon mot de passe.'}
              </span>
            </div>
            <div className="champ">
              <label htmlFor={`${id}-copie`}>Répète le mot de passe</label>
              <input
                id={`${id}-copie`}
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                value={copie}
                disabled={enCours}
                onChange={(e) => setCopie(e.target.value)}
              />
            </div>
            <label className="option">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
              <span>Afficher le mot de passe</span>
            </label>
            <Message type="attention">
              Sans ce mot de passe, la sauvegarde ne pourra pas être récupérée. Personne ne peut le retrouver à ta place :
              note-le dans un endroit sûr.
            </Message>
          </>
        ) : (
          <Message type="attention">
            Cette sauvegarde n'est pas chiffrée. Toute personne ayant accès au fichier pourra consulter les données qu'il
            contient. Conserve ce fichier dans un endroit sûr.
          </Message>
        )}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="actions">
          <button className="bouton principal" disabled={enCours}>
            {enCours ? 'Création en cours…' : 'Créer la sauvegarde'}
          </button>
          <button type="button" className="bouton" disabled={enCours} onClick={fermer}>
            Annuler
          </button>
        </div>
      </form>
    </Dialogue>
  );
}

function telecharger(contenu: Blob, nom: string) {
  const adresse = URL.createObjectURL(contenu);
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nom;
  lien.click();
  // Laisse au navigateur le temps de lire un gros fichier avant de libérer l'adresse.
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
}
