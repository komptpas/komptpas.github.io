import { estSafari } from '../appareil';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { useProfil, useSession } from '../../coordination/session';
import { LONGUEUR_NOM_MAX, type Profil } from '../../donnees/profils';
import { dateCourte, messageErreur } from '../texte';
import { Confirmation, Dialogue } from './Dialogue';
import { Message } from './Message';

export function FormulaireNom(props: {
  etiquette: string;
  action: string;
  initial?: string;
  valider: (nom: string) => Promise<void>;
  annuler?: () => void;
}) {
  const id = useId();
  const [nom, setNom] = useState(props.initial ?? '');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  return (
    <form
      className="formulaire"
      onSubmit={async (evenement) => {
        evenement.preventDefault();
        setEnCours(true);
        setErreur('');
        try {
          await props.valider(nom);
        } catch (cause) {
          setErreur(messageErreur(cause));
        }
        setEnCours(false);
      }}
    >
      <div className="champ">
        <label htmlFor={id}>{props.etiquette}</label>
        <input
          id={id}
          type="text"
          autoComplete="given-name"
          maxLength={LONGUEUR_NOM_MAX}
          value={nom}
          aria-describedby={erreur ? `${id}-erreur` : undefined}
          onChange={(e) => setNom(e.target.value)}
        />
      </div>
      {erreur && (
        <div id={`${id}-erreur`}>
          <Message type="erreur">{erreur}</Message>
        </div>
      )}
      <div className="actions">
        <button className="bouton principal" disabled={enCours}>
          {props.action}
        </button>
        {props.annuler && (
          <button type="button" className="bouton" onClick={props.annuler}>
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}

type Fenetre = { type: 'creer' } | { type: 'renommer' | 'supprimer'; profil: Profil };

export function Profils() {
  const { profil: actif } = useProfil();
  const { profils, ouvrirProfil, creer, renommer, supprimer } = useSession();
  const naviguer = useNavigate();
  const [fenetre, setFenetre] = useState<Fenetre | null>(null);
  const [erreur, setErreur] = useState('');
  const fermer = () => setFenetre(null);

  return (
    <>
      <p>
        Chaque profil a ses propres cours, travaux et réglages. Les profils séparent les données, mais ne les protègent pas :
        une personne qui utilise ta session sur cet ordinateur et ce navigateur peut les ouvrir.
      </p>
      {estSafari() && (
        <p>
          Safari peut effacer ton travail si tu n'utilises pas le site pendant 7 jours. Sur Mac, préfère Chrome, Edge ou Firefox. Sinon,
          fais souvent une sauvegarde.
        </p>
      )}
      <ul className="liste-profils">
        {profils.map((profil) => (
          <li key={profil.id}>
            <span className="nom">
              {profil.nom}
              <small>{profil.id === actif.id ? 'Profil ouvert' : `Créé le ${dateCourte(profil.creeLe)}`}</small>
            </span>
            {profil.id !== actif.id && (
              <button
                className="bouton"
                aria-label={`Ouvrir le profil ${profil.nom}`}
                onClick={async () => {
                  try {
                    await ouvrirProfil(profil);
                    void naviguer('/');
                  } catch (cause) {
                    setErreur(messageErreur(cause));
                  }
                }}
              >
                Ouvrir
              </button>
            )}
            <button
              className="bouton-lien"
              aria-label={`Renommer ${profil.nom}`}
              onClick={() => setFenetre({ type: 'renommer', profil })}
            >
              Renommer
            </button>
            <button
              className="bouton-lien"
              aria-label={`Supprimer ${profil.nom}`}
              onClick={() => setFenetre({ type: 'supprimer', profil })}
            >
              Supprimer
            </button>
          </li>
        ))}
      </ul>
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="actions">
        <button className="bouton" onClick={() => setFenetre({ type: 'creer' })}>
          Ajouter un profil
        </button>
      </div>

      {fenetre?.type === 'creer' && (
        <Dialogue titre="Ajouter un profil" fermer={fermer}>
          <FormulaireNom
            etiquette="Prénom ou nom"
            action="Créer et ouvrir"
            annuler={fermer}
            valider={async (nom) => {
              await creer(nom);
              void naviguer('/');
            }}
          />
        </Dialogue>
      )}
      {fenetre?.type === 'renommer' && (
        <Dialogue titre="Renommer le profil" fermer={fermer}>
          <FormulaireNom
            etiquette="Nouveau nom"
            action="Renommer"
            initial={fenetre.profil.nom}
            annuler={fermer}
            valider={async (nom) => {
              await renommer(fenetre.profil.id, nom);
              fermer();
            }}
          />
        </Dialogue>
      )}
      {fenetre?.type === 'supprimer' && (
        <Confirmation
          titre={`Supprimer le profil ${fenetre.profil.nom} ?`}
          action="Supprimer le profil"
          fermer={fermer}
          confirmer={() => supprimer(fenetre.profil.id)}
        >
          <p>
            Tous ses documents, travaux, corrections et réglages seront effacés de ce navigateur. Sans fichier de sauvegarde,
            tu ne pourras pas les récupérer.
          </p>
        </Confirmation>
      )}
    </>
  );
}
