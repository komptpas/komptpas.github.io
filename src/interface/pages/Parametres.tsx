import { estSafari } from '../appareil';
import { useState } from 'react';
import { Link } from 'react-router';
import { useProfil, useSession } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import { lire } from '../../donnees/depot';
import type { OutilRapide, Preferences, SuiviSauvegarde } from '../../donnees/modeles';
import type { Papier, VueBureau } from '../../metier/bureau/types';
import { VERSION_APPLICATION } from '../../version';
import { RAPIDES } from '../bureau/Outils';
import { Export } from '../composants/Export';
import { Message } from '../composants/Message';
import { Profils } from '../composants/Profils';
import { Restauration } from '../composants/Restauration';
import { dateHeure, taille } from '../texte';

const TAILLES: [Preferences['tailleTexte'], string][] = [
  ['normale', 'Normale'],
  ['grande', 'Grande'],
  ['tresGrande', 'Très grande'],
];

export function Parametres() {
  return (
    <>
      <div className="entete-page">
        <h1>Paramètres et données</h1>
      </div>
      <div className="sections">
        <Sauvegardes />
        <section>
          <h2>Profils</h2>
          <Profils />
        </section>
        <Affichage />
        <Bureau />
        <Stockage />
        <p className="discret">
          KOMPT'PAS, version {VERSION_APPLICATION} · <a href="./licences.txt">Licences des composants</a>
        </p>
      </div>
    </>
  );
}

function Sauvegardes() {
  const { profil, preferences } = useProfil();
  const { modifierPreferences } = useSession();
  const [fenetre, setFenetre] = useState<'export' | 'restauration' | null>(null);
  const { valeur, recharger } = useDonnees(
    async () => ({ suivi: await lire<SuiviSauvegarde>('parametres', profil.id, 'sauvegarde') }),
    [profil.id],
  );
  const suivi = valeur?.suivi;
  const fermer = () => {
    setFenetre(null);
    recharger();
  };
  return (
    <section>
      <h2>Sauvegardes</h2>
      <p>
        Une sauvegarde contient tout ton profil : documents, travaux, corrections, notes et réglages. Elle te permet de le
        retrouver après une panne ou sur un autre ordinateur. <Link to="/aide">Comprendre les sauvegardes</Link>
      </p>
      {valeur && (
        <p>
          {suivi?.derniereLe
            ? `Dernière sauvegarde : ${dateHeure(suivi.derniereLe)}, ${suivi.chiffree ? 'protégée par mot de passe' : 'non protégée'}.`
            : "Tu n'as pas encore créé de sauvegarde pour ce profil."}
        </p>
      )}
      <div className="actions">
        <button className="bouton principal" onClick={() => setFenetre('export')}>
          Créer une sauvegarde
        </button>
        <button className="bouton" onClick={() => setFenetre('restauration')}>
          Restaurer une sauvegarde
        </button>
      </div>
      <label className="option">
        <input
          type="checkbox"
          checked={preferences.rappelSauvegarde}
          onChange={(e) => modifierPreferences({ rappelSauvegarde: e.target.checked })}
        />
        <span>Me rappeler de sauvegarder quand mon travail récent n'a pas été exporté</span>
      </label>
      {fenetre === 'export' && <Export fermer={fermer} />}
      {fenetre === 'restauration' && <Restauration fermer={fermer} />}
    </section>
  );
}

function Affichage() {
  const { preferences } = useProfil();
  const { modifierPreferences } = useSession();
  return (
    <section>
      <h2>Affichage</h2>
      <fieldset>
        <legend>Taille du texte</legend>
        {TAILLES.map(([valeur, libelle]) => (
          <label key={valeur} className="option">
            <input
              type="radio"
              name="tailleTexte"
              checked={preferences.tailleTexte === valeur}
              onChange={() => modifierPreferences({ tailleTexte: valeur })}
            />
            <span>{libelle}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Navigation</legend>
        <label className="option">
          <input
            type="checkbox"
            checked={preferences.menuReduit}
            onChange={(e) => modifierPreferences({ menuReduit: e.target.checked })}
          />
          <span>
            Réduire le menu latéral
            <small>Sur ordinateur, n'affiche que les icônes.</small>
          </span>
        </label>
        <label className="option">
          <input
            type="checkbox"
            checked={!preferences.progressionMasquee}
            onChange={(e) => modifierPreferences({ progressionMasquee: !e.target.checked })}
          />
          <span>Afficher ma progression sur l'accueil</span>
        </label>
      </fieldset>
    </section>
  );
}

function Bureau() {
  const { preferences } = useProfil();
  const { modifierPreferences } = useSession();
  const { bureau, outilsRapides, raccourcisLettres } = preferences;
  const ordre = Object.keys(RAPIDES) as OutilRapide[];
  return (
    <section>
      <h2>Bureau numérique</h2>
      <div className="filtres">
        <label className="champ">
          <span className="etiquette">Papier des nouvelles feuilles</span>
          <select value={bureau.papier} onChange={(e) => modifierPreferences({ bureau: { ...bureau, papier: e.target.value as Papier } })}>
            <option value="blanche">Blanc</option>
            <option value="quadrillee">Quadrillé</option>
            <option value="lignee">Ligné</option>
          </select>
        </label>
        <label className="champ">
          <span className="etiquette">Présentation à l'ouverture</span>
          <select value={bureau.mode} onChange={(e) => modifierPreferences({ bureau: { ...bureau, mode: e.target.value as VueBureau['mode'] } })}>
            <option value="continue">Vue continue</option>
            <option value="page">Page par page</option>
          </select>
        </label>
      </div>
      <p className="discret">Ces deux réglages s'appliquent aux prochains exercices et aux prochaines feuilles libres.</p>
      <fieldset>
        <legend>Outils toujours visibles à côté des feuilles</legend>
        <div className="choix-outils">
          {ordre.map((o) => (
            <label key={o} className="option">
              <input
                type="checkbox"
                checked={outilsRapides.includes(o)}
                onChange={(e) => modifierPreferences({ outilsRapides: ordre.filter((x) => (x === o ? e.target.checked : outilsRapides.includes(x))) })}
              />
              <span>{RAPIDES[o][0]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="option">
        <input type="checkbox" checked={raccourcisLettres} onChange={(e) => modifierPreferences({ raccourcisLettres: e.target.checked })} />
        <span>
          Raccourcis à une seule lettre
          <small>Par exemple T pour un compte en T. Ils ne fonctionnent jamais pendant que tu écris dans une case.</small>
        </span>
      </label>
    </section>
  );
}

function Stockage() {
  const [refuse, setRefuse] = useState(false);
  const { valeur: stockage, recharger } = useDonnees(async () => {
    const [estimation, protege] = await Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()]);
    return { usage: estimation?.usage, quota: estimation?.quota, protege };
  }, []);
  const { usage, quota, protege } = stockage ?? {};
  return (
    <section>
      <h2>Stockage dans ce navigateur</h2>
      {estSafari() && (
        <Message type="attention">
          Safari peut effacer les données d'un site après 7 jours sans clic ni frappe. Sur Mac, préfère Chrome, Edge ou Firefox. Si tu
          restes sur Safari, fais une sauvegarde après chaque séance importante.
        </Message>
      )}
      {usage !== undefined && quota ? (
        <>
          <progress className="jauge" value={usage} max={quota} aria-label="Espace utilisé" />
          <p>
            Environ {taille(usage)} utilisés sur {taille(quota)} autorisés, tous profils confondus. C'est une estimation du navigateur : elle
            peut être inférieure à la taille réelle de tes PDF.
          </p>
          {usage / quota > 0.8 && (
            <Message type="attention">
              L'espace disponible devient faible. Crée une sauvegarde externe avant de supprimer des éléments dont tu n'as plus
              besoin. KOMPT'PAS n'efface jamais rien de lui-même.
            </Message>
          )}
        </>
      ) : (
        stockage && <p>Ce navigateur n'indique pas l'espace utilisé.</p>
      )}
      {protege === true && <p>Le navigateur s'est engagé à ne pas effacer ces données de lui-même.</p>}
      {protege === false && (
        <>
          <p>
            Le navigateur pourrait effacer ces données s'il manque de place. Tu peux lui demander de les conserver ; il reste
            libre de refuser.
          </p>
          <div className="actions">
            <button
              className="bouton"
              onClick={async () => {
                setRefuse(!(await navigator.storage.persist()));
                recharger();
              }}
            >
              Demander la conservation
            </button>
          </div>
          {refuse && (
            <Message type="attention">
              Le navigateur a refusé pour l'instant. Des sauvegardes régulières restent ta meilleure protection.
            </Message>
          )}
        </>
      )}
    </section>
  );
}
