import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { chargerEssai, commencer, devoiler, devoilerExercice, trouverExercice, type Suivi } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import type { ErreurEtudiant } from '../../donnees/modeles';
import { NATURES } from '../../metier/correction/types';
import { reduireA } from '../../metier/exercices/aide';
import type { Exercice } from '../../metier/exercices/types';
import { exerciceDeBase, occurrences } from '../../metier/suivi/erreurs';
import { FicheErreur } from '../composants/FicheErreur';
import { Message } from '../composants/Message';
import { SolutionComplete } from '../composants/SolutionComplete';
import { dateCourte, messageErreur } from '../texte';
import { cheminFiche, Filtre, SuiviIllisible, useGeneration, useSuivi } from './Exercices';

const PERIODES: [string, string][] = [['7', '7 derniers jours'], ['30', '30 derniers jours'], ['90', '3 derniers mois']];

const PAR_PAGE = 10;

export function MesErreurs() {
  const [parametres] = useSearchParams();
  const { etat, valeur: suivi, recharger } = useSuivi();
  const corrigees = parametres.get('etat') === 'corrigees';
  const nombre = (e: ErreurEtudiant['etat']) => suivi?.erreurs.filter((x) => x.etat === e).length ?? 0;
  return (
    <>
      <div className="entete-page">
        <h1>Mes erreurs</h1>
        <p>Seules tes réponses fausses arrivent ici, jamais une case laissée vide. Une erreur est corrigée quand tu réussis le même point dans un nouvel essai. Rien n'est jamais effacé.</p>
        <p>La solution montre l'exercice corrigé en entier : elle compte donc comme vue pour toutes les erreurs de cet exercice.</p>
      </div>
      <nav className="onglets" aria-label="État des erreurs">
        <Link to="/erreurs" aria-current={corrigees ? undefined : 'page'}>
          À corriger ({nombre('aCorriger')})
        </Link>
        <Link to="/erreurs?etat=corrigees" aria-current={corrigees ? 'page' : undefined}>
          Corrigées ({nombre('corrigee')})
        </Link>
      </nav>
      {!corrigees && nombre('ecartee') > 0 && (
        <p className="discret">
          {nombre('ecartee') > 1 ? `${nombre('ecartee')} réponses laissées vides avaient été comptées à tort comme des erreurs : elles ont été retirées de cette liste.` : "Une réponse laissée vide avait été comptée à tort comme une erreur : elle a été retirée de cette liste."} Tes essais sont intacts.
        </p>
      )}
      {etat.statut === 'erreur' && <SuiviIllisible />}
      {suivi && <Liste key={`${corrigees}${parametres.get('competence')}`} suivi={suivi} etat={corrigees ? 'corrigee' : 'aCorriger'} competence={parametres.get('competence') ?? ''} recharger={recharger} />}
    </>
  );
}

function Liste({ suivi, etat, competence, recharger }: { suivi: Suivi; etat: ErreurEtudiant['etat']; competence: string; recharger: () => void }) {
  const [filtres, setFiltres] = useState({ matiere: '', chapitre: '', competence, nature: '', periode: '', tri: '' });
  const [montrees, setMontrees] = useState(PAR_PAGE);
  const toutes = suivi.erreurs.filter((e) => e.etat === etat);
  const { matieres } = suivi.catalogue;
  const chapitres = matieres.flatMap((m) => m.chapitres);
  const intitules = new Map(chapitres.flatMap((c) => c.notions.flatMap((n) => n.competences)).map((c) => [c.id, c.intitule]));
  const depuis = filtres.periode ? new Date(Date.now() - Number(filtres.periode) * 86_400_000).toISOString() : '';
  const visibles = toutes
    .filter(
      (e) =>
        (!filtres.matiere || e.exercice.matiereId === filtres.matiere) &&
        (!filtres.chapitre || e.exercice.chapitreIds.includes(filtres.chapitre)) &&
        (!filtres.competence || e.constat.competence === filtres.competence) &&
        (!filtres.nature || e.constat.nature === filtres.nature) &&
        e.derniereLe >= depuis,
    )
    .sort((a, b) => b.derniereLe.localeCompare(a.derniereLe) * (filtres.tri === 'anciennes' ? -1 : 1));
  const changer = (cle: keyof typeof filtres) => (valeur: string) => {
    setFiltres({ ...filtres, [cle]: valeur });
    setMontrees(PAR_PAGE);
  };
  if (toutes.length === 0) {
    return etat === 'aCorriger' ? (
      <p>
        Tu n'as aucune erreur à corriger. <Link to="/exercices">Choisir un exercice</Link>
      </p>
    ) : (
      <p>Tes erreurs corrigées apparaîtront ici, avec leur historique.</p>
    );
  }
  return (
    <>
      <div className="filtres" role="group" aria-label="Filtres">
        <Filtre nom="Matière" valeur={filtres.matiere} changer={changer('matiere')} options={matieres.map((m) => [m.id, `${m.niveau} · ${m.titre}`])} />
        <Filtre nom="Chapitre" valeur={filtres.chapitre} changer={changer('chapitre')} options={chapitres.filter((c) => toutes.some((e) => e.exercice.chapitreIds.includes(c.id))).map((c) => [c.id, `${matieres.length > 1 ? `${matieres.find((m) => m.chapitres.includes(c))!.niveau} · ` : ''}${c.titre}`])} />
        <Filtre nom="Compétence" valeur={filtres.competence} changer={changer('competence')} options={[...new Set(toutes.map((e) => e.constat.competence))].map((c) => [c, intitules.get(c) ?? c])} />
        <Filtre nom="Type d'erreur" valeur={filtres.nature} changer={changer('nature')} options={[...new Set(toutes.map((e) => e.constat.nature))].map((n) => [n, NATURES[n]])} />
        <Filtre nom="Période" valeur={filtres.periode} changer={changer('periode')} options={PERIODES} />
        <label className="champ">
          <span className="etiquette">Ordre</span>
          <select value={filtres.tri} onChange={(e) => changer('tri')(e.target.value)}>
            <option value="">Plus récentes d'abord</option>
            <option value="anciennes">Plus anciennes d'abord</option>
          </select>
        </label>
      </div>
      <h2 className="visuellement-cache">{etat === 'aCorriger' ? 'Erreurs à corriger' : 'Erreurs corrigées'}</h2>
      {visibles.length === 0 && <p>Aucune erreur ne correspond à ces filtres.</p>}
      {visibles.slice(0, montrees).map((e) => (
        <UneErreur key={e.id} erreur={e} suivi={suivi} competence={intitules.get(e.constat.competence)} recharger={recharger} />
      ))}
      {visibles.length > montrees && (
        <p className="actions">
          <button className="bouton" onClick={() => setMontrees(montrees + PAR_PAGE)}>
            Afficher {Math.min(PAR_PAGE, visibles.length - montrees)} erreurs de plus
          </button>
          <span className="discret">
            {montrees} affichées sur {visibles.length}
          </span>
        </p>
      )}
    </>
  );
}

function UneErreur({ erreur, suivi, competence, recharger }: { erreur: ErreurEtudiant; suivi: Suivi; competence?: string; recharger: () => void }) {
  const { profil, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const generation = useGeneration();
  const [probleme, setProbleme] = useState('');
  /** Exercice affiché en entier avec sa solution ; absent, elle est masquée. */
  const [solution, setSolution] = useState<Exercice>();
  const { constat, exercice, tentativeId } = erreur;
  const correction = suivi.corrections.get(tentativeId);
  const origine = suivi.tentatives.find((t) => t.id === tentativeId);
  const chapitres = suivi.catalogue.matieres.flatMap((m) => m.chapitres).filter((c) => exercice.chapitreIds.includes(c.id));
  const aCorriger = erreur.etat === 'aCorriger';
  // Après avoir vu la solution d'un exercice généré, seule une variante compte.
  const reduit = aCorriger && !(erreur.solutionVueLe && exercice.generation) ? reduireA(exercice, constat.cle) : null;
  const fois = occurrences(erreur);
  const agir = (action: () => Promise<unknown>) => void action().catch((cause) => setProbleme(messageErreur(cause)));
  const mode = origine?.mode === 'apprentissage' ? 'apprentissage' : 'autonome';
  const ouvrir = async (choisi: Exercice, reprise: boolean) => {
    const essai = reprise ? await chargerEssai(profil.id, tentativeId) : null;
    if (reprise && !essai) throw new Error("L'essai d'origine est introuvable. Tu peux refaire l'exercice.");
    const id = await commencer(enregistreur, choisi, { mode, ...(essai ? { origine: essai } : {}) });
    void naviguer(`/bureau/${id}${reprise && constat.elementId ? `?element=${constat.elementId}` : ''}`);
  };
  const etape = correction?.revele[constat.cle] ?? 0;
  const voirSolution = () =>
    agir(async () => {
      // Un exercice réduit à un seul point montre la solution de l'exercice d'origine.
      const base = exerciceDeBase(exercice.id);
      const complet = base === exercice.id ? exercice : ((await trouverExercice(suivi, profil.id, base)) ?? exercice);
      await devoilerExercice(profil.id, exercice.id);
      setSolution(complet);
      recharger();
    });
  return (
    <FicheErreur
      constat={constat}
      etape={etape}
      avancer={
        correction &&
        ((suivante) =>
          suivante >= 3
            ? voirSolution()
            : agir(async () => {
                await devoiler(profil.id, correction, suivante, constat.cle);
                recharger();
              }))
      }
      suite={solution && <SolutionComplete exercice={solution} sources={suivi.catalogue.sources} />}
    >
      {(etape >= 3 || solution) && (
        <button className="bouton" aria-expanded={!!solution} onClick={() => (solution ? setSolution(undefined) : voirSolution())}>
          {solution ? "Masquer l'exercice corrigé" : "Voir l'exercice corrigé en entier"}
        </button>
      )}
      {aCorriger && (
        <>
          {!erreur.solutionVueLe && (
            <button className="bouton principal" onClick={() => agir(() => ouvrir(exercice, true))}>
              Reprendre à cet endroit
            </button>
          )}
          {reduit && (
            <button className="bouton" onClick={() => agir(() => ouvrir(reduit, false))}>
              Refaire seulement ce point
            </button>
          )}
          {exercice.generation && (
            <button className="bouton" onClick={() => generation.variante(exercice)}>
              Générer un exercice similaire
            </button>
          )}
        </>
      )}
      <Link to={cheminFiche(exercice.id)}>Voir l'exercice</Link>
      <p className="discret" style={{ width: '100%' }}>
        {exercice.titre}
        {chapitres.length > 0 && ` · ${chapitres.map((c) => c.titre).join(', ')}`}
        {competence && ` · ${competence}`}
        <br />
        {fois > 1 ? `Commise ${fois} fois, la dernière le ${dateCourte(erreur.derniereLe)}` : `Commise le ${dateCourte(erreur.derniereLe)}`}
        {!aCorriger && `. Corrigée le ${dateCourte(erreur.historique.findLast((h) => h.type === 'corrigee')?.le ?? erreur.derniereLe)}`}.
        {aCorriger && erreur.solutionVueLe && (exercice.generation ? " Tu as vu la solution : réussis un exercice similaire pour corriger cette erreur." : " Tu as vu la solution : refais l'exercice depuis le début, sans la regarder, pour corriger cette erreur.")}
      </p>
      {probleme && <Message type="erreur">{probleme}</Message>}
      {generation.erreur}
    </FicheErreur>
  );
}
