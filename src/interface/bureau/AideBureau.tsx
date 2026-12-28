/** Aide du bureau. En pratique autonome, elle n'indique jamais si une réponse est juste. */
import { useState } from 'react';
import { chargerCatalogue } from '../../coordination/cours';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { Bloc } from '../../contenu/types';
import type { Tentative, TypeAide } from '../../donnees/modeles';
import type { ContenuBureau } from '../../metier/bureau/types';
import { corriger, erreursEnCours } from '../../metier/correction/corriger';
import type { Constat } from '../../metier/correction/types';
import { debloquer, exempleDifferent } from '../../metier/exercices/aide';
import { normaliser } from '../../metier/recherche';
import { Blocs } from '../composants/Blocs';
import { FicheErreur } from '../composants/FicheErreur';
import { messageErreur } from '../texte';

interface Props {
  tentative: Tentative;
  lireContenu: () => ContenuBureau;
  noterAide: (type: TypeAide, cle?: string) => void;
  signaler: (elements: string[]) => void;
}
const SANS_SOURCES = new Map();

export function AideBureau({ tentative, lireContenu, noterAide, signaler }: Props) {
  const { exercice, mode } = tentative;
  const [reponse, setReponse] = useState<{ titre: string; blocs: Bloc[] }>();
  const [etapes, setEtapes] = useState(0);
  const dire = (type: TypeAide, titre: string, blocs: Bloc[]) => {
    noterAide(type);
    setReponse({ titre, blocs });
  };
  const lignes = (textes: string[]): Bloc[] => textes.map((texte) => ({ type: 'texte', texte }));
  const rappel = () => {
    const suivantes = Math.min(etapes + 1, exercice.methode.length);
    setEtapes(suivantes);
    dire('methode', `Méthode, étape ${suivantes} sur ${exercice.methode.length}`, [{ type: 'liste', ordonnee: true, elements: exercice.methode.slice(0, suivantes) }]);
  };
  const exemple = () => {
    try {
      dire('exemple', 'Un exemple avec d’autres données', exempleDifferent(exercice) ?? lignes(["Je n'ai pas encore d'exemple préparé pour ce type d'exercice. Regarde l'exemple résolu du chapitre."]));
    } catch (cause) {
      setReponse({ titre: 'Exemple indisponible', blocs: lignes([messageErreur(cause)]) });
    }
  };
  return (
    <div className="aide-bureau">
      {mode === 'apprentissage' && <Verification tentative={tentative} lireContenu={lireContenu} noterAide={noterAide} signaler={signaler} />}
      <section>
        <h3>Demander de l'aide</h3>
        <p className="discret">Ces aides sont préparées à l'avance. {mode === 'autonome' && 'Elles ne disent pas si ton travail est juste.'}</p>
        <div className="aide-choix">
          <button className="bouton" onClick={() => dire('consigne', 'La consigne autrement', lignes([exercice.consigne]))}>
            Reformuler la consigne
          </button>
          <button className="bouton" disabled={exercice.methode.length === 0} onClick={rappel}>
            {etapes === 0 ? 'Rappeler la méthode' : 'Étape suivante de la méthode'}
          </button>
          <button className="bouton" onClick={exemple}>
            Voir un autre exemple
          </button>
          <button className="bouton" onClick={() => dire('blocage', 'Pour repartir', lignes(debloquer(exercice, lireContenu())))}>
            Je suis bloqué
          </button>
        </div>
        <div aria-live="polite">
          {reponse && (
            <div className="aide-reponse">
              <h4>{reponse.titre}</h4>
              <Blocs blocs={reponse.blocs} sources={SANS_SOURCES} />
            </div>
          )}
        </div>
      </section>
      <Definitions noterAide={noterAide} />
    </div>
  );
}

/** Mode apprentissage : signale les erreurs déjà présentes, sans parler de ce qui reste à faire. */
function Verification({ tentative, lireContenu, noterAide, signaler }: Props) {
  const [resultat, setResultat] = useState<{ erreurs: Constat[]; justes: number }>();
  const [etapes, setEtapes] = useState<Record<string, number>>({});
  const verifier = () => {
    const correction = corriger(tentative.exercice, lireContenu());
    const erreurs = erreursEnCours(correction);
    setResultat({ erreurs, justes: correction.points.filter((p) => p.etat === 'juste').length });
    signaler(erreurs.flatMap((e) => e.elementId ?? []));
  };
  const premiere = resultat?.erreurs[0];
  return (
    <section>
      <h3>Vérifier mon travail</h3>
      <button className="bouton principal" onClick={verifier}>
        Vérifier maintenant
      </button>
      <div role="status">
        {resultat && !premiere && (
          <p>{resultat.justes > 0 ? "Aucune erreur dans ce que tu as déjà fait. Tu peux continuer." : "Il n'y a encore rien à vérifier. Commence par la première étape."}</p>
        )}
        {resultat && resultat.erreurs.length > 1 && <p>{resultat.erreurs.length} points à revoir. Voici le premier : il explique peut-être les suivants.</p>}
      </div>
      {premiere && (
        <FicheErreur
          constat={premiere}
          etape={etapes[premiere.cle] ?? 0}
          avancer={(etape) => {
            setEtapes({ ...etapes, [premiere.cle]: etape });
            noterAide((['indice', 'explication', 'solution'] as const)[etape - 1]!, premiere.cle);
          }}
        />
      )}
    </section>
  );
}

function Definitions({ noterAide }: Pick<Props, 'noterAide'>) {
  const { profil } = useProfil();
  const [mot, setMot] = useState('');
  const { valeur } = useDonnees(async () => {
    const { matieres } = await chargerCatalogue(profil.id);
    return matieres.flatMap((m) => m.chapitres.flatMap((c) => c.notions.flatMap((n) => n.blocs.filter((b) => b.type === 'definition'))));
  }, [profil.id]);
  const recherche = normaliser(mot);
  const trouvees = recherche.length < 2 ? [] : (valeur ?? []).filter((d) => normaliser(d.terme).includes(recherche)).slice(0, 4);
  return (
    <section>
      <h3>Chercher un mot du cours</h3>
      <input type="search" aria-label="Mot du cours" placeholder="Créance, solde, débit…" value={mot} onChange={(e) => setMot(e.target.value)} onBlur={() => trouvees.length > 0 && noterAide('definition')} />
      {recherche.length >= 2 && valeur && trouvees.length === 0 && <p className="discret">Aucune définition trouvée pour ce mot.</p>}
      <Blocs blocs={trouvees} sources={SANS_SOURCES} />
    </section>
  );
}
