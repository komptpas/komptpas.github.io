import { useState } from 'react';
import { Link } from 'react-router';
import { basculerListe } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import type { EntreeListe, NomListe } from '../../donnees/modeles';
import { Message } from '../composants/Message';
import { dateCourte, messageErreur, NIVEAUX_DIFFICULTE } from '../texte';
import { cheminFiche, ORIGINES, SuiviIllisible, useSuivi } from './Exercices';

export function Favoris() {
  const { etat, valeur: suivi, recharger } = useSuivi();
  return (
    <>
      <div className="entete-page">
        <h1>Favoris et à refaire</h1>
        <p>Tu ranges toi-même tes exercices ici, depuis leur fiche ou leur correction. Un exercice peut être dans les deux listes.</p>
      </div>
      {etat.statut === 'erreur' && <SuiviIllisible />}
      {suivi && (
        <>
          <Liste nom="aRefaire" titre="À refaire" vide="Aucun exercice à refaire pour l'instant." entrees={suivi.listes} recharger={recharger} />
          <Liste nom="favoris" titre="Favoris" vide="Aucun favori pour l'instant." entrees={suivi.listes} recharger={recharger} />
        </>
      )}
    </>
  );
}

function Liste({ nom, titre, vide, entrees, recharger }: { nom: NomListe; titre: string; vide: string; entrees: EntreeListe[]; recharger: () => void }) {
  const { profil } = useProfil();
  const [erreur, setErreur] = useState('');
  const siennes = entrees.filter((e) => e.liste === nom).sort((a, b) => b.le.localeCompare(a.le));
  return (
    <section className="matiere">
      <h2>{titre}</h2>
      {siennes.length === 0 && <p className="discret">{vide}</p>}
      {siennes.length > 0 && (
        <ul className="liste-exercices">
          {siennes.map(({ id, exercice, le }) => (
            <li key={id}>
              <span className="exercice-texte">
                <Link to={cheminFiche(exercice.id)}>{exercice.titre}</Link>
                <small>
                  {ORIGINES[exercice.origine]} · {NIVEAUX_DIFFICULTE[exercice.difficulte]} · ajouté le {dateCourte(le)}
                </small>
              </span>
              <button
                className="bouton-lien"
                aria-label={`Retirer de la liste ${titre} : ${exercice.titre}`}
                onClick={() =>
                  basculerListe(profil.id, nom, exercice, true)
                    .then(recharger)
                    .catch((cause) => setErreur(messageErreur(cause)))
                }
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
    </section>
  );
}
