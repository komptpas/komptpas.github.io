import { useState } from 'react';
import { Link } from 'react-router';
import { chargerAccueil, rappelNecessaire, reporterRappel } from '../../coordination/accueil';
import { useProfil, useSession } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { Activite, AutoEvaluation } from '../../donnees/modeles';
import type { Matiere } from '../../contenu/types';
import type { Suggestion } from '../../metier/suivi/progression';
import { Icone } from '../composants/Icone';
import { Message } from '../composants/Message';
import { dateCourte, dateHeure } from '../texte';
import { useGeneration } from './Exercices';

const TYPES: Record<Activite['type'], string> = { note: 'Note', cours: 'Cours', exercice: 'Exercice', examen: 'Examen' };

const ETATS: Record<AutoEvaluation['etat'], string> = {
  nonEtudiee: 'Pas encore étudiées',
  enCours: "En cours d'apprentissage",
  aRetravailler: 'À retravailler',
  penseAvoirCompris: 'Je pense avoir compris',
  acquise: 'Acquises selon moi',
};

export function Accueil() {
  const { profil, preferences, enregistreur } = useProfil();
  const { modifierPreferences } = useSession();
  const { etat, valeur: donnees } = useDonnees(async () => {
    await enregistreur.vider();
    return chargerAccueil(profil.id);
  }, [profil.id]);
  const [rappelMasque, setRappelMasque] = useState(false);

  const rappel =
    donnees &&
    !rappelMasque &&
    preferences.rappelSauvegarde &&
    rappelNecessaire({ modifieLe: donnees.modification?.le, profilCreeLe: profil.creeLe, sauvegarde: donnees.sauvegarde });

  return (
    <>
      <div className="entete-page">
        <h1>Bonjour {profil.nom},</h1>
        <p>Que veux-tu travailler aujourd'hui ?</p>
      </div>

      {etat.statut === 'erreur' && (
        <Message type="erreur">Ton activité n'a pas pu être lue. Recharge la page pour réessayer.</Message>
      )}

      {rappel && (
        <Message type="attention">
          <p>Ton travail récent n'existe que dans ce navigateur. Exporte une sauvegarde pour le mettre à l'abri.</p>
          <div className="actions">
            <Link to="/parametres">Faire une sauvegarde</Link>
            <button
              className="bouton-lien"
              onClick={() => {
                setRappelMasque(true);
                enregistreur.programmer({
                  type: 'mettre',
                  magasin: 'parametres',
                  valeur: { ...donnees.sauvegarde, id: 'sauvegarde', rappelReporteAu: reporterRappel() } as { id: string },
                });
              }}
            >
              Me le rappeler dans une semaine
            </button>
          </div>
        </Message>
      )}

      {donnees?.activite && <Reprendre activite={donnees.activite} />}
      {donnees && donnees.aussi.length > 0 && (
        <p>
          {donnees.activite ? 'Tu peux aussi reprendre : ' : 'Tu peux reprendre : '}
          {donnees.aussi.map((a, i) => (
            <span key={a.chemin}>
              {i > 0 && ', '}
              <Link to={a.chemin}>{a.titre}</Link>
            </span>
          ))}
        </p>
      )}

      <nav className="acces" aria-label="Accès principaux">
        <Link to="/cours">
          <Icone nom="cours" />
          <span>
            <strong>Mes cours</strong>
            <small>Comprendre les notions et les méthodes</small>
          </span>
        </Link>
        <Link to="/exercices">
          <Icone nom="exercices" />
          <span>
            <strong>Mes exercices</strong>
            <small>S'entraîner, seul ou avec des indices</small>
          </span>
        </Link>
      </nav>

      <section className="bloc">
        <h2>Continuer mon apprentissage</h2>
        {donnees?.suggestions.length ? (
          <Suggestions suggestions={donnees.suggestions} />
        ) : (
          <p>
            Aucune suggestion pour l'instant. Elles apparaîtront ici selon les notions que tu auras étudiées et tes difficultés.
            Tu resteras libre de choisir autre chose.
          </p>
        )}
        {donnees && donnees.erreursACorriger > 0 && (
          <Link to="/erreurs">
            {donnees.erreursACorriger === 1 ? '1 erreur à corriger' : `${donnees.erreursACorriger} erreurs à corriger`}
          </Link>
        )}
      </section>

      <div className="accueil-secondaire">
        <section className="bloc">
          <h2>Derniers exercices terminés</h2>
          {donnees?.derniersExercices.length ? (
            <ul className="liste-simple">
              {donnees.derniersExercices.map((tentative) => (
                <li key={tentative.id}>
                  <span>{donnees.corrections.has(tentative.id) ? <Link to={`/exercices/correction/${tentative.id}`}>{tentative.titre}</Link> : tentative.titre}</span>
                  <span className="discret">{dateCourte(tentative.termineeLe!)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="discret">Tes trois derniers exercices et leurs corrections s'afficheront ici.</p>
          )}
        </section>

        <section className="bloc">
          <h2>Ma progression</h2>
          {!preferences.progressionMasquee &&
            (donnees?.evaluations.length ? (
              <ul className="liste-simple">
                {(Object.keys(ETATS) as AutoEvaluation['etat'][]).map((etatNotion) => (
                  <li key={etatNotion}>
                    <span>{ETATS[etatNotion]}</span>
                    <span>{donnees.evaluations.filter((e) => e.etat === etatNotion).length}</span>
                  </li>
                ))}
                <ParChapitre matieres={donnees.matieres} evaluations={donnees.evaluations} />
              </ul>
            ) : (
              <p className="discret">Tu verras ici combien de notions tu estimes comprises ou à retravailler.</p>
            ))}
          <button
            className="bouton-lien"
            aria-expanded={!preferences.progressionMasquee}
            onClick={() => modifierPreferences({ progressionMasquee: !preferences.progressionMasquee })}
          >
            {preferences.progressionMasquee ? 'Afficher ma progression' : 'Masquer cette section'}
          </button>
        </section>
      </div>
    </>
  );
}

function Suggestions({ suggestions }: { suggestions: Suggestion[] }) {
  const generation = useGeneration();
  return (
    <>
      <ul className="liste-exercices" style={{ width: '100%' }}>
        {suggestions.map((s) => (
          <li key={s.titre}>
            <span className="exercice-texte">
              <strong>{s.titre}</strong>
              <small>{s.raison}</small>
            </span>
            {s.modele ? (
              <button className="bouton" aria-label={`Préparer : ${s.titre}`} onClick={() => generation.generer(s.modele!)}>
                Préparer l'exercice
              </button>
            ) : (
              <Link className="bouton" to={s.chemin!} aria-label={`Ouvrir : ${s.titre}`}>
                Ouvrir
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="discret">Ce sont des idées : tu peux choisir autre chose.</p>
      {generation.erreur}
    </>
  );
}

/** Distingue les notions étudiées de celles que l'étudiant estime maîtriser. */
function ParChapitre({ matieres, evaluations }: { matieres: Matiere[]; evaluations: AutoEvaluation[] }) {
  const etats = new Map(evaluations.map((e) => [e.id, e.etat]));
  const lignes = matieres.flatMap((m) =>
    m.chapitres.map((c) => {
      const suivies = c.notions.map((n) => etats.get(n.id)).filter((e) => e && e !== 'nonEtudiee');
      return { cle: `${m.id}/${c.id}`, titre: `${m.titre} : ${c.titre}`, total: c.notions.length, etudiees: suivies.length, acquises: suivies.filter((e) => e === 'acquise').length };
    }),
  );
  return lignes
    .filter((l) => l.etudiees > 0)
    .map((l) => (
      <li key={l.cle}>
        <Link to="/progression">{l.titre}</Link>
        <small className="discret">
          {l.etudiees} étudiées sur {l.total}, {l.acquises} acquises selon toi
        </small>
      </li>
    ));
}

function Reprendre({ activite }: { activite: Activite }) {
  return (
    <section className="reprise">
      <div className="reprise-texte">
        <h2>Reprendre mon travail</h2>
        <p className="reprise-cible">{activite.titre}</p>
        <p>
          {TYPES[activite.type]}, {dateHeure(activite.le)}
        </p>
      </div>
      <Link className="bouton" to={activite.chemin}>
        Reprendre <Icone nom="fleche" />
      </Link>
    </section>
  );
}
