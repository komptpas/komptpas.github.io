/** Bibliothèque d'examens. Ils sont préparés et vérifiés à l'avance : aucun n'est créé au moment de commencer. */
import { useState } from 'react';
import { Link } from 'react-router';
import type { TypeExamen } from '../../contenu/types';
import { statutDe } from '../../metier/suivi/progression';
import { NIVEAUX_DIFFICULTE } from '../texte';
import { cheminFiche, Filtre, ListeEssais, origineDe, STATUTS, SuiviIllisible, useSuivi } from './Exercices';

const TYPES: Record<TypeExamen, string> = { interrogation: 'Interrogation', synthese: 'Synthèse', blanc: 'Examen blanc' };
const DUREES: Record<string, [string, (minutes: number) => boolean]> = {
  courte: ["Jusqu'à 45 minutes", (m) => m <= 45],
  moyenne: ['De 46 à 90 minutes', (m) => m > 45 && m <= 90],
  longue: ['Plus de 90 minutes', (m) => m > 90],
};
const VIDES = { niveau: '', matiere: '', chapitre: '', competence: '', difficulte: '', duree: '', type: '' };

export function Examens() {
  const { etat, valeur: suivi } = useSuivi();
  const [filtres, setFiltres] = useState(VIDES);
  if (etat.statut === 'erreur') return <SuiviIllisible />;
  const changer = (cle: keyof typeof VIDES) => (valeur: string) => setFiltres({ ...filtres, [cle]: valeur });
  const examens = suivi?.examens ?? [];
  const chapitres = (suivi?.catalogue.matieres ?? []).flatMap((m) => m.chapitres).filter((c) => examens.some((e) => e.chapitreIds.includes(c.id)));
  const niveauDe = (id: string) => suivi!.catalogue.matieres.find((m) => m.chapitres.some((c) => c.id === id))!.niveau;
  const competences = chapitres.flatMap((c) => c.notions.flatMap((n) => n.competences)).filter((c) => examens.some((e) => e.competences.includes(c.id)));
  const visibles = examens.filter(
    (e) =>
      (!filtres.niveau || e.niveau === filtres.niveau) &&
      (!filtres.matiere || e.matiereId === filtres.matiere) &&
      (!filtres.chapitre || e.chapitreIds.includes(filtres.chapitre)) &&
      (!filtres.competence || e.competences.includes(filtres.competence)) &&
      (!filtres.difficulte || e.difficulte === Number(filtres.difficulte)) &&
      (!filtres.duree || DUREES[filtres.duree]![1](e.duree)) &&
      (!filtres.type || e.examen!.type === filtres.type),
  );
  const passes = (suivi?.tentatives ?? []).filter((t) => t.mode === 'examen');
  return (
    <>
      <div className="entete-page">
        <h1>Examens</h1>
        <p>Entraîne-toi dans les conditions de l'examen, avec ou sans chronomètre. Tu reçois ta note et une correction détaillée à la fin.</p>
      </div>
      {!suivi && <p role="status">Ouverture des examens…</p>}
      {suivi && (
        <>
          <div className="filtres" role="group" aria-label="Filtres">
            <Filtre nom="Niveau" valeur={filtres.niveau} changer={changer('niveau')} options={[...new Set(examens.map((e) => e.niveau))].map((n) => [n, n])} />
            <Filtre
              nom="Matière"
              valeur={filtres.matiere}
              changer={changer('matiere')}
              options={suivi.catalogue.matieres.filter((m) => examens.some((e) => e.matiereId === m.id)).map((m) => [m.id, `${m.niveau} · ${m.titre}`])}
            />
            <Filtre nom="Chapitre" valeur={filtres.chapitre} changer={changer('chapitre')} options={chapitres.map((c) => [c.id, `${niveauDe(c.id)} · ${c.numero}. ${c.titre}`])} />
            <Filtre nom="Compétence" valeur={filtres.competence} changer={changer('competence')} options={competences.map((c) => [c.id, c.intitule])} />
            <Filtre nom="Difficulté" valeur={filtres.difficulte} changer={changer('difficulte')} options={Object.entries(NIVEAUX_DIFFICULTE).filter(([d]) => examens.some((e) => e.difficulte === Number(d)))} />
            <Filtre nom="Durée" valeur={filtres.duree} changer={changer('duree')} options={Object.entries(DUREES).map(([id, [nom]]) => [id, nom])} />
            <Filtre nom="Type" valeur={filtres.type} changer={changer('type')} options={Object.entries(TYPES)} />
          </div>
          {visibles.length === 0 ? (
            <div className="bloc">
              <p>Aucun examen ne correspond à ces filtres.</p>
              <button className="bouton-lien" onClick={() => setFiltres(VIDES)}>
                Effacer les filtres
              </button>
            </div>
          ) : (
            <ul className="liste-exercices">
              {visibles.map((e) => (
                <li key={e.id}>
                  <span className="exercice-texte">
                    <strong>{e.titre}</strong>
                    <span>{e.examen!.description}</span>
                    <small>
                      {TYPES[e.examen!.type]} · {NIVEAUX_DIFFICULTE[e.difficulte]} · {e.duree} minutes · {STATUTS[statutDe(e.id, suivi.tentatives)]}
                    </small>
                    <small>{origineDe(e)}</small>
                  </span>
                  <Link className="bouton" to={cheminFiche(e.id)} aria-label={`Ouvrir : ${e.titre}`}>
                    Ouvrir
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p>
            Tu peux aussi passer n'importe quel <Link to="/exercices">exercice</Link> en mode examen.
          </p>
          {passes.length > 0 && (
            <section className="entete-page">
              <h2>Mes examens</h2>
              <ListeEssais essais={passes} suivi={suivi} />
            </section>
          )}
        </>
      )}
    </>
  );
}
