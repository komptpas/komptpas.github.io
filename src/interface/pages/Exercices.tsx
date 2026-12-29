import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { basculerListe, chargerSuivi, commencer, conserverExercice, estDans, trouverExercice, type Suivi } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { Mode, NomListe, Tentative } from '../../donnees/modeles';
import { noter } from '../../metier/correction/corriger';
import { combinaisonPossible, combinerExercices, genererExercice, niveauProche, nouvelleGraine } from '../../metier/exercices/generation';
import { modeleDe, MODELES } from '../../metier/exercices/modeles';
import type { Categorie, Difficulte, Exercice, Modele, Origine } from '../../metier/exercices/types';
import { plusDifficile, statutDe, type Statut } from '../../metier/suivi/progression';
import { Confirmation } from '../composants/Dialogue';
import { Message } from '../composants/Message';
import { dateHeure, messageErreur, NIVEAUX_DIFFICULTE, NOMS_MODES } from '../texte';

export function useSuivi() {
  const { profil, enregistreur } = useProfil();
  return useDonnees(async () => {
    await enregistreur.vider();
    return chargerSuivi(profil.id);
  }, [profil.id]);
}
export const SuiviIllisible = () => <Message type="erreur">Tes exercices n'ont pas pu être lus. Recharge la page.</Message>;

/** Prépare un exercice vérifié, le conserve et ouvre sa fiche. */
export function useGeneration() {
  const { enregistreur } = useProfil();
  const naviguer = useNavigate();
  const [erreur, setErreur] = useState('');
  const preparer = (creer: () => Exercice) => {
    try {
      const exercice = creer();
      conserverExercice(enregistreur, exercice);
      void naviguer(cheminFiche(exercice.id));
    } catch (cause) {
      setErreur(messageErreur(cause));
    }
  };
  return {
    erreur: erreur && <Message type="erreur">{erreur}</Message>,
    preparer,
    generer: (modele: Modele, difficulte: Difficulte = modele.difficultes[0]!) => preparer(() => genererExercice(modele, difficulte)),
    /** Même type d'exercice, avec d'autres données. */
    variante: (exercice: Exercice, difficulte: Difficulte = exercice.difficulte) =>
      preparer(() => {
        const ids = exercice.generation!.modeles;
        const modele = modeleDe(ids[0]!)!;
        return ids.length > 1 ? combinerExercices(ids, difficulte, nouvelleGraine()) : genererExercice(modele, niveauProche(modele, difficulte));
      }),
  };
}
export const cheminFiche = (id: string) => `/exercices/fiche/${encodeURIComponent(id)}`;

export const ORIGINES: Record<Origine, string> = {
  cours: 'Exercice original du cours',
  genere: "Exercice généré par KOMPT'PAS",
  combinaison: "Combinaison générée par KOMPT'PAS",
};
export const origineDe = (exercice: Exercice) => (exercice.examen && exercice.origine !== 'cours' ? "Examen préparé et vérifié par KOMPT'PAS" : exercice.examen ? 'Examen de ton cours' : ORIGINES[exercice.origine]);
export const STATUTS: Record<Statut, string> = { nouveau: 'Pas encore fait', commence: 'Commencé', termine: 'Terminé' };
const VUES: { id: Categorie | 'historique'; titre: string }[] = [
  { id: 'cible', titre: 'Exercices ciblés' },
  { id: 'combine', titre: 'Exercices combinés' },
  { id: 'synthese', titre: 'Synthèse' },
  { id: 'historique', titre: 'Historique' },
];

export function Exercices() {
  const [parametres] = useSearchParams();
  const { etat, valeur: suivi } = useSuivi();
  const vue = VUES.find((v) => v.id === parametres.get('vue'))?.id ?? 'cible';
  return (
    <>
      <div className="entete-page">
        <h1>Exercices</h1>
        <p>Choisis ce que tu veux travailler. Tous les niveaux sont accessibles, dans l'ordre que tu veux.</p>
      </div>
      <nav className="onglets" aria-label="Types d'exercices">
        {VUES.map((v) => (
          <Link key={v.id} to={`/exercices?vue=${v.id}`} aria-current={v.id === vue ? 'page' : undefined}>
            {v.titre}
          </Link>
        ))}
        <Link to="/favoris">Favoris et à refaire</Link>
        <Link to="/examens">Examens blancs</Link>
      </nav>
      {etat.statut === 'erreur' && <SuiviIllisible />}
      {suivi && (vue === 'historique' ? <Historique suivi={suivi} /> : <Catalogue key={vue} suivi={suivi} categorie={vue} />)}
    </>
  );
}

/* ---------- Catalogue ---------- */

interface Entree {
  id: string;
  titre: string;
  description: string;
  origine: Origine;
  niveau: string;
  matiereId: string;
  chapitreIds: string[];
  competences: string[];
  difficultes: Difficulte[];
  statut: Statut;
  aRefaire: boolean;
  modele?: Modele;
}

function entrees(suivi: Suivi, categorie: Categorie): Entree[] {
  const aRefaire = (test: (e: Exercice) => boolean) => suivi.listes.some((l) => l.liste === 'aRefaire' && test(l.exercice));
  return [
    ...suivi.duCours
      .filter((e) => e.categorie === categorie)
      .map((e) => ({ ...e, description: e.pages ? `Page ${e.pages.debut} de ton syllabus` : '', difficultes: [e.difficulte], statut: statutDe(e.id, suivi.tentatives), aRefaire: aRefaire((x) => x.id === e.id) })),
    ...MODELES.filter((m) => m.categorie === categorie).map((modele) => {
      const essais = suivi.tentatives.filter((t) => t.exercice.famille === modele.id);
      const statut: Statut = essais.length === 0 ? 'nouveau' : essais[0]!.termineeLe ? 'termine' : 'commence';
      return { ...modele, origine: 'genere' as const, statut, aRefaire: aRefaire((x) => x.famille === modele.id), modele };
    }),
  ];
}

/** Au-delà, la liste des compétences attend le choix d'un chapitre. */
const COMPETENCES_MAX = 20;
const FILTRES_VIDES = { niveau: '', matiere: '', chapitre: '', competence: '', difficulte: '', origine: '', statut: '' };

function Catalogue({ suivi, categorie }: { suivi: Suivi; categorie: Categorie }) {
  const [filtres, setFiltres] = useState(FILTRES_VIDES);
  const generation = useGeneration();
  const { matieres } = suivi.catalogue;
  const toutes = entrees(suivi, categorie);
  const visibles = toutes.filter(
    (e) =>
      (!filtres.niveau || e.niveau === filtres.niveau) &&
      (!filtres.matiere || e.matiereId === filtres.matiere) &&
      (!filtres.chapitre || e.chapitreIds.includes(filtres.chapitre)) &&
      (!filtres.competence || e.competences.includes(filtres.competence)) &&
      (!filtres.difficulte || e.difficultes.includes(Number(filtres.difficulte) as Difficulte)) &&
      (!filtres.origine || e.origine === filtres.origine) &&
      (!filtres.statut || (filtres.statut === 'aRefaire' ? e.aRefaire : e.statut === filtres.statut)),
  );
  const chapitres = matieres.filter((m) => !filtres.matiere || m.id === filtres.matiere).flatMap((m) => m.chapitres);
  // B1 et B2 ont chacun un chapitre 1 : le niveau évite de les confondre.
  const niveauDe = (id: string) => (matieres.length > 1 ? `${matieres.find((m) => m.chapitres.some((c) => c.id === id))!.niveau} · ` : '');
  const utiles = chapitres.filter((c) => toutes.some((e) => e.chapitreIds.includes(c.id)));
  const competences = utiles.filter((c) => !filtres.chapitre || c.id === filtres.chapitre).flatMap((c) => c.notions.flatMap((n) => n.competences));
  const pratiquees = competences.filter((c) => toutes.some((e) => e.competences.includes(c.id)));
  const changer = (cle: keyof typeof filtres) => (valeur: string) =>
    setFiltres({ ...filtres, [cle]: valeur, ...(cle === 'matiere' ? { chapitre: '', competence: '' } : cle === 'chapitre' ? { competence: '' } : {}) });
  return (
    <>
      {categorie === 'combine' && <Composer suivi={suivi} />}
      <div className="filtres" role="group" aria-label="Filtres">
        <Filtre nom="Niveau" valeur={filtres.niveau} changer={changer('niveau')} options={[...new Set(toutes.map((e) => e.niveau))].map((n) => [n, n])} />
        <Filtre nom="Matière" valeur={filtres.matiere} changer={changer('matiere')} options={matieres.map((m) => [m.id, `${m.niveau} · ${m.titre}`])} />
        <Filtre nom="Chapitre" valeur={filtres.chapitre} changer={changer('chapitre')} options={utiles.map((c) => [c.id, `${niveauDe(c.id)}${c.numero}. ${c.titre}`])} />
        <Filtre nom="Compétence" valeur={filtres.competence} changer={changer('competence')} options={pratiquees.map((c) => [c.id, c.intitule])} attente={!filtres.chapitre && pratiquees.length > COMPETENCES_MAX ? "Choisis d'abord un chapitre" : undefined} />
        <Filtre nom="Difficulté" valeur={filtres.difficulte} changer={changer('difficulte')} options={Object.entries(NIVEAUX_DIFFICULTE)} />
        <Filtre nom="Origine" valeur={filtres.origine} changer={changer('origine')} options={[['cours', 'Cours'], ['genere', 'Généré']]} />
        <Filtre nom="Statut" valeur={filtres.statut} changer={changer('statut')} options={[...Object.entries(STATUTS), ['aRefaire', 'À refaire']]} />
      </div>
      {generation.erreur}
      {visibles.length === 0 ? (
        <div className="bloc">
          <p>Aucun exercice ne correspond à ces filtres.</p>
          <button className="bouton-lien" onClick={() => setFiltres(FILTRES_VIDES)}>
            Effacer les filtres
          </button>
        </div>
      ) : (
        <ul className="liste-exercices">
          {visibles.map((e) => (
            <li key={e.id}>
              <span className="exercice-texte">
                <strong>{e.titre}</strong>
                {e.description && <span>{e.description}</span>}
                <small>
                  {ORIGINES[e.origine]} · {STATUTS[e.statut]}
                  {e.aRefaire && ' · À refaire'}
                </small>
              </span>
              {e.modele ? (
                <BoutonGenerer key={filtres.difficulte} modele={e.modele} depart={Number(filtres.difficulte) as Difficulte} generer={generation.generer} />
              ) : (
                <Link className="bouton" to={cheminFiche(e.id)} aria-label={`Ouvrir : ${e.titre}`}>
                  Ouvrir
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function BoutonGenerer({ modele, generer, depart }: { modele: Modele; generer: (modele: Modele, difficulte: Difficulte) => void; depart?: Difficulte }) {
  const [difficulte, setDifficulte] = useState<Difficulte>(depart && modele.difficultes.includes(depart) ? depart : modele.difficultes[0]!);
  return (
    <span className="actions">
      <select style={{ width: 'auto' }} aria-label={`Difficulté : ${modele.titre}`} value={difficulte} onChange={(e) => setDifficulte(Number(e.target.value) as Difficulte)}>
        {modele.difficultes.map((d) => (
          <option key={d} value={d}>
            {NIVEAUX_DIFFICULTE[d]}
          </option>
        ))}
      </select>
      <button className="bouton" aria-label={`Générer un exercice : ${modele.titre}`} onClick={() => generer(modele, difficulte)}>
        Générer un exercice
      </button>
    </span>
  );
}

/** `attente` remplace une liste trop longue par ce qu'il faut choisir d'abord. */
export function Filtre({ nom, valeur, changer, options, attente }: { nom: string; valeur: string; changer: (valeur: string) => void; options: [string, string][]; attente?: string }) {
  return (
    <label className="champ">
      <span className="etiquette">{nom}</span>
      <select value={valeur} disabled={!!attente} onChange={(e) => changer(e.target.value)}>
        <option value="">{attente ?? 'Tout'}</option>
        {!attente && options.map(([id, titre]) => (
          <option key={id} value={id}>
            {titre}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Combinaison choisie par l'étudiant, ou proposée d'après ses difficultés. */
function Composer({ suivi }: { suivi: Suivi }) {
  const [choix, setChoix] = useState<string[]>([]);
  const [difficulte, setDifficulte] = useState<Difficulte>(2);
  const generation = useGeneration();
  const cibles = MODELES.filter((m) => m.categorie === 'cible');
  const chapitres = suivi.catalogue.matieres.flatMap((m) => m.chapitres);
  const proposer = () => {
    const erreurs = suivi.erreurs.filter((e) => e.etat === 'aCorriger').map((e) => e.constat.competence);
    const poids = (m: Modele) => m.competences.filter((c) => erreurs.includes(c)).length - (suivi.tentatives.some((t) => t.exercice.famille === m.id) ? 0.5 : 0) + Math.random() / 4;
    const ranges = [...cibles].sort((a, b) => poids(b) - poids(a));
    const second = ranges.find((m) => combinaisonPossible([ranges[0]!.id, m.id]) && m !== ranges[0]);
    setChoix([ranges[0]!.id, ...(second ? [second.id] : [])]);
  };
  const possible = combinaisonPossible(choix);
  const melange = new Set(cibles.filter((m) => choix.includes(m.id)).map((m) => m.matiereId)).size > 1;
  return (
    <section className="bloc">
      <h2>Composer une combinaison</h2>
      <p>Choisis au moins deux compétences à réunir dans un même exercice, ou demande une suggestion.</p>
      <fieldset className="choix-liste">
        <legend className="visuellement-cache">Compétences à combiner</legend>
        {cibles.map((m) => (
          <label key={m.id} className="option">
            <input type="checkbox" checked={choix.includes(m.id)} onChange={(e) => setChoix(e.target.checked ? [...choix, m.id] : choix.filter((c) => c !== m.id))} />
            <span>
              {m.titre}
              <small>{m.niveau} · {m.chapitreIds.map((id) => chapitres.find((c) => c.id === id)?.titre ?? id).join(', ')}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {choix.length >= 2 && melange && <p className="discret">Choisis des compétences d'un même niveau : B1 ou B2.</p>}
      {choix.length >= 2 && !possible && !melange && <p className="discret">Garde un seul grand travail (bilan, comptes en T ou journal) et ajoute des exercices courts. Pour enchaîner plusieurs grands travaux, choisis « Du journal au grand livre » ou une synthèse.</p>}
      <div className="actions">
        <label className="actions">
          Difficulté
          <select style={{ width: 'auto' }} value={difficulte} onChange={(e) => setDifficulte(Number(e.target.value) as Difficulte)}>
            {Object.entries(NIVEAUX_DIFFICULTE).slice(0, 4).map(([d, nom]) => (
              <option key={d} value={d}>
                {nom}
              </option>
            ))}
          </select>
        </label>
        <button className="bouton" onClick={proposer}>
          Me suggérer une combinaison
        </button>
        <button className="bouton principal" disabled={!possible} onClick={() => generation.preparer(() => combinerExercices(choix, difficulte))}>
          Créer l'exercice combiné
        </button>
      </div>
      {generation.erreur}
    </section>
  );
}

/* ---------- Historique ---------- */

export function resumeEssai(tentative: Tentative, suivi: Suivi) {
  if (!tentative.termineeLe) return tentative.echeance && Date.parse(tentative.echeance) < Date.now() ? 'Temps écoulé, à corriger' : 'En cours';
  const correction = suivi.corrections.get(tentative.id);
  if (!correction) return 'Terminé';
  const erreurs = correction.erreurs.length === 0 ? 'aucune erreur' : correction.erreurs.length === 1 ? '1 erreur' : `${correction.erreurs.length} erreurs`;
  const vides = correction.nonFaits?.length ?? 0;
  const resume = `${erreurs}${vides > 0 ? `, ${vides} ${vides > 1 ? 'points non faits' : 'point non fait'}` : ''}`;
  return tentative.mode === 'examen' ? `${String(noter(correction).surVingt).replace('.', ',')}/20, ${resume}` : `Terminé, ${resume}`;
}

export function ListeEssais({ essais, suivi }: { essais: Tentative[]; suivi: Suivi }) {
  return (
    <ul className="liste-exercices">
      {essais.map((t) => (
        <li key={t.id}>
          <span className="exercice-texte">
            <strong>{t.titre}</strong>
            <small>
              {NOMS_MODES[t.mode]}
              {t.type === 'correction' && ', travail repris pour correction'} · {dateHeure(t.termineeLe ?? t.modifieeLe)}
            </small>
            <small>
              {resumeEssai(t, suivi)}
              {t.aides.length > 0 && ` · ${t.aides.length} ${t.aides.length > 1 ? 'aides consultées' : 'aide consultée'}`}
            </small>
          </span>
          {t.termineeLe ? <Link to={`/exercices/correction/${t.id}`}>Voir la correction</Link> : <Link to={`/bureau/${t.id}`}>Reprendre</Link>}
        </li>
      ))}
    </ul>
  );
}

function Historique({ suivi }: { suivi: Suivi }) {
  if (suivi.tentatives.length === 0) return <p>Tu n'as pas encore fait d'exercice. Tes essais et leurs corrections seront conservés ici.</p>;
  return <ListeEssais essais={suivi.tentatives} suivi={suivi} />;
}

/* ---------- Fiche d'un exercice ---------- */

export function PageExercice() {
  const { id = '' } = useParams();
  return <Fiche key={id} id={id} />;
}

function Fiche({ id }: { id: string }) {
  const { profil, preferences, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const { etat, valeur, recharger } = useDonnees(async () => {
    await enregistreur.vider();
    const suivi = await chargerSuivi(profil.id);
    return { suivi, exercice: await trouverExercice(suivi, profil.id, id) };
  }, [profil.id, id]);
  const generation = useGeneration();
  const [modeChoisi, setMode] = useState<Mode>('apprentissage');
  const [chrono, setChrono] = useState(true);
  const [minutes, setMinutes] = useState<number>();
  const [planAutorise, setPlanAutorise] = useState(true);
  const [calculatriceAutorisee, setCalculatriceAutorisee] = useState(true);
  const [erreur, setErreur] = useState('');
  const [recommencer, setRecommencer] = useState(false);
  const { pathname } = useLocation();

  if (etat.statut === 'erreur') return <SuiviIllisible />;
  if (!valeur) return <p role="status">Ouverture de l'exercice…</p>;
  const { suivi, exercice } = valeur;
  if (!exercice) {
    return (
      <div className="entete-page">
        <h1>Exercice introuvable</h1>
        <p>Il vient peut-être d'un fichier de cours que tu as retiré.</p>
        <p>
          <Link to="/exercices">Voir les exercices</Link>
        </p>
      </div>
    );
  }
  // Un examen de la bibliothèque se passe toujours en mode examen, avec ses propres règles.
  const { examen } = exercice;
  if (examen && !pathname.startsWith('/examens')) return <Navigate to={`/examens/fiche/${encodeURIComponent(id)}`} replace />;
  const mode = examen ? 'examen' : modeChoisi;
  const essais = suivi.tentatives.filter((t) => t.exerciceId === exercice.id).sort((a, b) => b.commenceeLe.localeCompare(a.commenceeLe));
  const enCours = essais[0] && !essais[0].termineeLe ? essais[0] : undefined;
  const chapitres = suivi.catalogue.matieres.flatMap((m) => m.chapitres.map((c) => ({ ...c, matiereId: m.id }))).filter((c) => exercice.chapitreIds.includes(c.id));
  const intitules = new Map(chapitres.flatMap((c) => c.notions.flatMap((n) => n.competences)).map((c) => [c.id, c.intitule]));
  const modele = exercice.generation?.modeles.length === 1 ? modeleDe(exercice.generation.modeles[0]!) : undefined;
  const suivante = plusDifficile(exercice, modele);
  const duree = minutes ?? exercice.duree;
  const demarrer = async () => {
    try {
      const essai = await commencer(enregistreur, exercice, {
        mode,
        reglages: preferences.bureau,
        ...(mode === 'examen' ? { planAutorise: examen?.autorisations.plan ?? planAutorise, calculatriceAutorisee: examen?.autorisations.calculatrice ?? calculatriceAutorisee, minutes: chrono ? Math.min(Math.max(Math.round(duree) || exercice.duree, 1), 600) : undefined } : {}),
      });
      void naviguer(`/bureau/${essai}`);
    } catch (cause) {
      setErreur(messageErreur(cause));
    }
  };
  return (
    <div className="fiche-exercice">
      <div className="entete-page">
        <p className="discret">
          {examen ? <Link to="/examens">Examens</Link> : <Link to="/exercices">Exercices</Link>}
        </p>
        <h1>{exercice.titre}</h1>
        {examen && <p>{examen.description}</p>}
        <p>
          {origineDe(exercice)} · {exercice.niveau} · {NIVEAUX_DIFFICULTE[exercice.difficulte]} · environ {exercice.duree} minutes
          {exercice.pages && ` · page ${exercice.pages.debut} de ton syllabus`}
        </p>
        {chapitres.length > 0 && (
          <p>
            Cours :{' '}
            {chapitres.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ', '}
                <Link to={`/cours/${c.matiereId}/${c.id}`}>{c.titre}</Link>
              </span>
            ))}
          </p>
        )}
        {exercice.competences.some((c) => intitules.has(c)) && (
          <ul className="cours-liste">
            {exercice.competences.filter((c) => intitules.has(c)).map((c) => (
              <li key={c}>{intitules.get(c)}</li>
            ))}
          </ul>
        )}
        <Classement exercice={exercice} suivi={suivi} recharger={recharger} />
      </div>

      {enCours && (
        <section>
          <h2>Essai en cours</h2>
          <p>
            {NOMS_MODES[enCours.mode]}, commencé le {dateHeure(enCours.commenceeLe)}. Tu le retrouveras exactement là où tu l'as laissé.
          </p>
          <div className="actions">
            <Link className="bouton principal" to={`/bureau/${enCours.id}`}>
              Reprendre
            </Link>
          </div>
        </section>
      )}

      <section>
        <h2>{essais.length > 0 ? 'Recommencer à zéro' : examen ? "Passer l'examen" : "Commencer l'exercice"}</h2>
        {!examen && <fieldset>
          <legend>Mode de travail</legend>
          {(
            [
              ['apprentissage', 'Tu peux vérifier ton travail à tout moment et recevoir des indices.'],
              ['autonome', "Tu travailles seul. L'aide explique la méthode, sans dire si c'est juste."],
              ['examen', 'Aucune aide. Tu reçois une note et la correction à la fin.'],
            ] as const
          ).map(([valeurMode, description]) => (
            <label key={valeurMode} className="option">
              <input type="radio" name="mode" checked={mode === valeurMode} onChange={() => setMode(valeurMode)} />
              <span>
                {NOMS_MODES[valeurMode]}
                <small>{description}</small>
              </span>
            </label>
          ))}
        </fieldset>}
        {mode === 'examen' && (
          <div className="formulaire">
            <label className="option">
              <input type="checkbox" checked={chrono} onChange={(e) => setChrono(e.target.checked)} />
              <span>
                Limiter le temps
                <small>Le temps continue si tu fermes le site. À la fin, ton travail est remis automatiquement.</small>
              </span>
            </label>
            {chrono && (
              <label className="champ" style={{ maxWidth: '10rem' }}>
                <span className="etiquette">Durée en minutes</span>
                <input type="number" min={1} max={600} value={duree || ''} onChange={(e) => setMinutes(Number(e.target.value))} />
              </label>
            )}
            {examen ? (
              <p>
                {examen.autorisations.plan ? 'Le plan comptable est autorisé' : "Le plan comptable n'est pas autorisé"}, {examen.autorisations.calculatrice ? 'la calculatrice est autorisée.' : "la calculatrice n'est pas autorisée."} Tu ne reçois aucune aide pendant
                l'examen.
              </p>
            ) : (
              <>
                <label className="option">
                  <input type="checkbox" checked={planAutorise} onChange={(e) => setPlanAutorise(e.target.checked)} />
                  <span>Autoriser le plan comptable</span>
                </label>
                <label className="option">
                  <input type="checkbox" checked={calculatriceAutorisee} onChange={(e) => setCalculatriceAutorisee(e.target.checked)} />
                  <span>Autoriser la calculatrice</span>
                </label>
              </>
            )}
            <p className="discret">
              Barème : chaque élément attendu (une écriture, une ouverture de compte, un solde, un poste, un total ou une réponse) vaut un point. Le total est ramené sur 20. Une
              erreur qui se répercute ailleurs n'est comptée qu'une fois.
            </p>
          </div>
        )}
        {erreur && <Message type="erreur">{erreur}</Message>}
        <div className="actions">
          <button className={`bouton${enCours ? '' : ' principal'}`} onClick={() => (essais.length > 0 ? setRecommencer(true) : void demarrer())}>
            {essais.length > 0 ? 'Recommencer à zéro' : examen ? "Commencer l'examen" : 'Commencer'}
          </button>
        </div>
      </section>

      {exercice.generation && (
        <section>
          <h2>Continuer à t'entraîner</h2>
          <div className="actions">
            <button className="bouton" onClick={() => generation.variante(exercice)}>
              Générer un exercice similaire
            </button>
            {suivante && (
              <button className="bouton" onClick={() => generation.variante(exercice, suivante)}>
                Augmenter la difficulté : {NIVEAUX_DIFFICULTE[suivante]}
              </button>
            )}
          </div>
          {generation.erreur}
        </section>
      )}
      {(exercice.origine === 'cours' || examen) && <Similaires exercice={exercice} />}

      {essais.length > 0 && (
        <section>
          <h2>Mes essais</h2>
          <ListeEssais essais={essais} suivi={suivi} />
        </section>
      )}
      {recommencer && (
        <Confirmation titre="Recommencer à zéro ?" action="Recommencer à zéro" fermer={() => setRecommencer(false)} confirmer={demarrer}>
          <p>Tu commenceras sur des feuilles vides. Tes essais précédents et leurs corrections restent dans ton historique.</p>
        </Confirmation>
      )}
    </div>
  );
}

/** Un exercice du cours n'est pas recopié : on propose les modèles qui travaillent les mêmes compétences. */
export function Similaires({ exercice, titre = 'Exercices similaires' }: { exercice: Pick<Exercice, 'competences'>; titre?: string }) {
  const generation = useGeneration();
  const modeles = MODELES.filter((m) => m.categorie === 'cible' && m.competences.some((c) => exercice.competences.includes(c)));
  if (modeles.length === 0) return null;
  return (
    <section>
      <h2>{titre}</h2>
      <p>Ces exercices utilisent des données créées par KOMPT'PAS. Chacun est vérifié avant de t'être proposé.</p>
      <ul className="liste-exercices">
        {modeles.map((m) => (
          <li key={m.id}>
            <span className="exercice-texte">
              <strong>{m.titre}</strong>
              <span>{m.description}</span>
            </span>
            <BoutonGenerer modele={m} generer={generation.generer} />
          </li>
        ))}
      </ul>
      {generation.erreur}
    </section>
  );
}

/** Favori et « à refaire » : deux listes indépendantes des erreurs. */
export function Classement({ exercice, suivi, recharger }: { exercice: Exercice; suivi: Suivi; recharger: () => void }) {
  const { profil } = useProfil();
  const [erreur, setErreur] = useState('');
  const bascule = (liste: NomListe, titre: string) => {
    const present = estDans(suivi.listes, liste, exercice.id);
    return (
      <button
        className="bouton"
        aria-pressed={present}
        onClick={() =>
          basculerListe(profil.id, liste, exercice, present)
            .then(recharger)
            .catch((cause) => setErreur(messageErreur(cause)))
        }
      >
        {present ? `Retirer : ${titre}` : `Ajouter : ${titre}`}
      </button>
    );
  };
  return (
    <>
      <div className="actions">
        {bascule('favoris', 'favoris')}
        {bascule('aRefaire', 'à refaire')}
      </div>
      {erreur && <Message type="erreur">{erreur}</Message>}
    </>
  );
}
