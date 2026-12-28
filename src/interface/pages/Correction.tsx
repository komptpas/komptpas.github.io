import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { chargerEssai, chargerSuivi, commencer, devoiler } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { ContenuBureau } from '../../metier/bureau/types';
import { noter } from '../../metier/correction/corriger';
import { travailDeReference } from '../../metier/correction/reference';
import type { Exercice } from '../../metier/exercices/types';
import { AnnexesRelues } from '../bureau/Documents';
import { Feuilles } from '../bureau/Feuilles';
import { Blocs } from '../composants/Blocs';
import { FicheErreur } from '../composants/FicheErreur';
import { Message } from '../composants/Message';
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
  const solutionVisible = correction.erreurs.length === 0 || correction.erreurs.every((e) => (correction.revele[e.cle] ?? 0) >= 3);
  const agir = (action: () => Promise<unknown>) => action().catch((cause) => setErreur(messageErreur(cause)));
  const avancer = (etape: number, cle?: string) => agir(async () => {
    await devoiler(profil.id, correction, etape, cle);
    recharger();
  });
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
        {correction.erreurs.length === 0 ? (
          <Message type="reussite">Ton travail est entièrement juste.</Message>
        ) : (
          <p>
            {justes.length > 0 && `${justes.length} ${justes.length > 1 ? 'éléments sont justes' : 'élément est juste'}. `}
            {correction.erreurs.length === 1 ? 'Il y a une erreur à comprendre.' : `Il y a ${correction.erreurs.length} erreurs à comprendre, dans l'ordre de résolution.`}
          </p>
        )}
        <Classement exercice={exercice} suivi={suivi} recharger={recharger} />
        {erreur && <Message type="erreur">{erreur}</Message>}
      </div>

      {correction.erreurs.length > 0 && (
        <section>
          <h2>Mes erreurs</h2>
          <p>Cherche d'abord avec l'indice : tu retiendras mieux. Si tu affiches la solution, il faudra {exercice.generation ? 'réussir un exercice similaire' : "refaire l'exercice depuis le début, sans la regarder,"} pour que l'erreur soit corrigée.</p>
          {!solutionVisible && (
            <div className="actions">
              <button className="bouton-lien" onClick={() => void avancer(3)}>
                Afficher toute la correction détaillée
              </button>
            </div>
          )}
          {correction.erreurs.map((e, i) => (
            <FicheErreur key={e.cle} constat={e} etape={correction.revele[e.cle] ?? 0} premiere={i === 0 && correction.erreurs.length > 1} avancer={(etape) => void avancer(etape, e.cle)} />
          ))}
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
        <Comparaison exercice={exercice} travail={travail.contenu} solution={solutionVisible} afficher={() => void avancer(3)} />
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
          {correction.erreurs.length > 0 && (
            <button className="bouton principal" onClick={() => void reprendre()}>
              Corriger mon travail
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

function Comparaison({ exercice, travail, solution, afficher }: { exercice: Exercice; travail: ContenuBureau; solution: boolean; afficher: () => void }) {
  const [vue, setVue] = useState<'etudiant' | 'reference'>('etudiant');
  const [zoom, setZoom] = useState(0.56);
  const montrer = (contenu: ContenuBureau, nom: string) => (
    <div className="comparaison-feuilles" tabIndex={0} role="group" aria-label={nom}>
      <Feuilles feuilles={contenu.feuilles.filter((f) => contenu.elements.some((e) => e.feuilleId === f.id))} contenu={contenu} compact zoom={zoom} questions={exercice.resolution.questions} />
      {contenu.elements.length === 0 && <p>Aucun élément sur ces feuilles.</p>}
    </div>
  );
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
          {montrer(travail, 'Mon travail')}
        </section>
        <section>
          <h3>Solution de référence</h3>
          {solution ? (
            <>
              {montrer(travailDeReference(exercice), 'Solution de référence')}
              <p className="discret">
                {exercice.origine === 'cours' ? "Corrigé établi et vérifié par KOMPT'PAS, à partir de ton syllabus." : "Solution vérifiée par KOMPT'PAS."} Une autre présentation correcte est acceptée.
              </p>
            </>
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
