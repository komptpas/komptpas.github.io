import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { chargerEssai, chargerSuivi, commencer, devoiler } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { ContenuBureau } from '../../metier/bureau/types';
import { noter } from '../../metier/correction/corriger';
import type { Exercice } from '../../metier/exercices/types';
import { AnnexesRelues } from '../bureau/Documents';
import { Blocs } from '../composants/Blocs';
import { FicheErreur } from '../composants/FicheErreur';
import { Message } from '../composants/Message';
import { FeuillesRelues, FeuillesSolution } from '../composants/SolutionComplete';
import { dateHeure, messageErreur, NOMS_MODES } from '../texte';
import { cheminFiche, Classement, SuiviIllisible, useGeneration } from './Exercices';

export function PageCorrection() {
  const { id = '' } = useParams();
  return <DetailCorrection key={id} id={id} />;
}

function DetailCorrection({ id }: { id: string }) {
  const { profil, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const generation = useGeneration();
  const [erreur, setErreur] = useState('');
  /** Augmente à chaque demande de la solution complète, pour y amener l'étudiant. */
  const [demande, setDemande] = useState(0);
  const { etat, valeur, recharger } = useDonnees(async () => {
    await enregistreur.vider();
    const [essai, suivi] = await Promise.all([chargerEssai(profil.id, id), chargerSuivi(profil.id)]);
    return { essai, suivi };
  }, [profil.id, id]);

  if (etat.statut === 'erreur') return <SuiviIllisible />;
  if (!valeur) return <p role="status">Ouverture de la correction…</p>;
  const { essai, suivi } = valeur;
  if (!essai?.correction) {
    return (
      <div className="entete-page">
        <h1>Correction introuvable</h1>
        <p>{essai ? "Cet exercice n'est pas encore validé." : 'Elle appartient peut-être à un autre profil.'}</p>
        <p>{essai ? <Link to={`/bureau/${id}`}>Reprendre l'exercice</Link> : <Link to="/exercices?vue=historique">Voir mon historique</Link>}</p>
      </div>
    );
  }
  const { tentative, travail, correction } = essai;
  const { exercice } = tentative;
  const examen = tentative.mode === 'examen';
  const note = noter(correction);
  const justes = correction.points.filter((p) => p.etat === 'juste');
  const vides = correction.nonFaits ?? [];
  const constats = [...correction.erreurs, ...vides];
  const rienFait = vides.length > 0 && !correction.points.some((p) => p.etat === 'juste' || p.etat === 'faux');
  const solutionVisible = constats.every((e) => (correction.revele[e.cle] ?? 0) >= 3);
  const agir = (action: () => Promise<unknown>) => action().catch((cause) => setErreur(messageErreur(cause)));
  const avancer = (etape: number, cle?: string) => agir(async () => {
    await devoiler(profil.id, correction, etape, cle);
    recharger();
  });
  const voirSolution = () => void avancer(3).then(() => setDemande((n) => n + 1));
  const reprendre = () => agir(async () => {
    const element = correction.erreurs[0]?.elementId;
    const essaiId = await commencer(enregistreur, exercice, { calculatriceAutorisee: true, mode: examen ? 'autonome' : tentative.mode, origine: { tentative, travail } });
    void naviguer(`/bureau/${essaiId}${element ? `?element=${element}` : ''}`);
  });
  return (
    <div className="correction">
      <div className="entete-page">
        <p className="discret">
          <Link to={cheminFiche(exercice.id)}>{tentative.titre}</Link>
        </p>
        <h1>Correction</h1>
        <p>
          {NOMS_MODES[tentative.mode]}, terminé le {dateHeure(tentative.termineeLe!)}
        </p>
        {examen && (
          <p>
            <span className="note-examen">{String(note.surVingt).replace('.', ',')}/20</span> soit {note.pourcentage} % ({note.obtenus} {note.obtenus > 1 ? 'points' : 'point'} sur {note.total})
          </p>
        )}
        {constats.length === 0 ? (
          <Message type="reussite">Ton travail est entièrement juste.</Message>
        ) : rienFait ? (
          <p>Tu n'as encore rien rempli. Aucune erreur n'est comptée.</p>
        ) : (
          <p>
            {justes.length > 0 && `${justes.length} ${justes.length > 1 ? 'éléments sont justes' : 'élément est juste'}. `}
            {correction.erreurs.length === 0 ? "Il n'y a aucune erreur dans ce que tu as fait." : correction.erreurs.length === 1 ? 'Il y a une erreur à comprendre.' : `Il y a ${correction.erreurs.length} erreurs à comprendre, dans l'ordre de résolution.`}
          </p>
        )}
        <Classement exercice={exercice} suivi={suivi} recharger={recharger} />
        {erreur && <Message type="erreur">{erreur}</Message>}
      </div>

      {correction.erreurs.length > 0 && (
        <section>
          <h2>Mes erreurs</h2>
          <p>Cherche d'abord avec l'indice : tu retiendras mieux. La solution montre l'exercice corrigé en entier. Si tu l'affiches, il faudra {exercice.generation ? 'réussir un exercice similaire' : "refaire l'exercice depuis le début, sans la regarder,"} pour que tes erreurs soient corrigées.</p>
          {!solutionVisible && (
            <div className="actions">
              <button className="bouton-lien" onClick={voirSolution}>
                Afficher toute la correction détaillée
              </button>
            </div>
          )}
          {correction.erreurs.map((e, i) => (
            <FicheErreur key={e.cle} constat={e} etape={correction.revele[e.cle] ?? 0} premiere={i === 0 && correction.erreurs.length > 1} avancer={(etape) => (etape >= 3 ? voirSolution() : void avancer(etape, e.cle))} />
          ))}
        </section>
      )}

      {vides.length > 0 && (
        <section>
          <h2>Pas encore fait ({vides.length})</h2>
          <p>Tu n'as rien écrit pour ces points. Ils ne sont pas ajoutés à tes erreurs{examen && ', mais ils ne rapportent pas de point'}.</p>
          <ul className="cours-liste">
            {vides.map((c) => (
              <li key={c.cle}>{c.element}</li>
            ))}
          </ul>
        </section>
      )}

      {justes.length > 0 && (
        <section>
          <details>
            <summary>Ce que tu as réussi ({justes.length})</summary>
            <ul className="cours-liste">
              {justes.map((p) => (
                <li key={p.cle}>{p.intitule}</li>
              ))}
            </ul>
          </details>
        </section>
      )}
      {correction.remarques.length > 0 && (
        <section>
          <h2>Remarques de présentation</h2>
          <p className="discret">Elles ne comptent pas comme des erreurs.</p>
          <ul className="cours-liste">
            {correction.remarques.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Comparer mon travail et la solution</h2>
        <Comparaison exercice={exercice} travail={travail.contenu} solution={solutionVisible} demande={demande} afficher={voirSolution} />
        <details>
          <summary>Relire l'énoncé</summary>
          <div className="corrige">
            <Blocs blocs={exercice.enonce} sources={suivi.catalogue.sources} />
            <AnnexesRelues annexes={exercice.annexes ?? []} />
          </div>
        </details>
      </section>

      <section>
        <h2>Et maintenant ?</h2>
        <div className="actions">
          {constats.length > 0 && (
            <button className="bouton principal" onClick={() => void reprendre()}>
              {correction.erreurs.length > 0 ? 'Corriger mon travail' : 'Continuer mon travail'}
            </button>
          )}
          {exercice.generation && (
            <button className="bouton" onClick={() => generation.variante(exercice)}>
              Générer un exercice similaire
            </button>
          )}
          <Link className="bouton" to={cheminFiche(exercice.id)}>
            Refaire cet exercice
          </Link>
          {correction.erreurs.length > 0 && <Link to="/erreurs">Voir toutes mes erreurs</Link>}
        </div>
        {generation.erreur}
      </section>
    </div>
  );
}

function Comparaison({ exercice, travail, solution, demande, afficher }: { exercice: Exercice; travail: ContenuBureau; solution: boolean; demande: number; afficher: () => void }) {
  const [vue, setVue] = useState<'etudiant' | 'reference'>('etudiant');
  const [zoom, setZoom] = useState(0.56);
  const titre = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (demande > 0 && solution) setVue('reference');
  }, [demande, solution]);
  useEffect(() => {
    if (demande === 0 || !solution || vue !== 'reference') return;
    titre.current?.focus({ preventScroll: true });
    titre.current?.scrollIntoView({ block: 'start' });
  }, [demande, solution, vue]);
  return (
    <>
      <div className="actions">
        <div className="comparaison-choix">
          <button className="bouton" aria-pressed={vue === 'etudiant'} onClick={() => setVue('etudiant')}>
            Mon travail
          </button>
          <button className="bouton" aria-pressed={vue === 'reference'} onClick={() => setVue('reference')}>
            Solution
          </button>
        </div>
        <label className="actions">
          Taille
          <input type="range" min={0.35} max={1.2} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
      </div>
      <div className="comparaison" data-vue={vue}>
        <section>
          <h3>Mon travail</h3>
          <FeuillesRelues exercice={exercice} contenu={travail} zoom={zoom} nom="Mon travail" />
        </section>
        <section>
          <h3 ref={titre} tabIndex={-1}>
            Solution de référence
          </h3>
          {solution ? (
            <FeuillesSolution exercice={exercice} zoom={zoom} />
          ) : (
            <div className="bloc">
              <p>La solution est masquée pour te laisser chercher.</p>
              <button className="bouton" onClick={afficher}>
                Afficher la solution
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
