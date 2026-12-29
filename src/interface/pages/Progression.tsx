import { useState } from 'react';
import { Link } from 'react-router';
import type { Suivi } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import type { Chapitre, Notion } from '../../contenu/types';
import type { AutoEvaluation, Objectif } from '../../donnees/modeles';
import { resultatDeNotion, type Resultat } from '../../metier/suivi/progression';
import { ETATS_NOTION } from '../texte';
import { SuiviIllisible, useSuivi } from './Exercices';

type Etat = AutoEvaluation['etat'];
const ETATS = Object.entries(ETATS_NOTION) as [Etat, string][];

export function MaProgression() {
  const { etat, valeur: suivi } = useSuivi();
  return (
    <>
      <div className="entete-page">
        <h1>Ma progression</h1>
        <p>C'est toi qui décides où tu en es. Les résultats de tes exercices sont affichés à côté, sans jamais changer ton avis. Ouvre un chapitre pour voir ses notions.</p>
      </div>
      {etat.statut === 'erreur' && <SuiviIllisible />}
      {suivi && <Matieres suivi={suivi} />}
    </>
  );
}

function Matieres({ suivi }: { suivi: Suivi }) {
  const { enregistreur } = useProfil();
  const [etats, setEtats] = useState(() => new Map(suivi.evaluations.map((e) => [e.id, e.etat])));
  const [objectif, setObjectif] = useState(suivi.objectif);
  const evaluer = (id: string, etat: Etat) => {
    setEtats(new Map(etats).set(id, etat));
    enregistreur.programmer({ type: 'mettre', magasin: 'autoevaluations', valeur: { id, etat } as AutoEvaluation });
  };
  const viser = (id: string, oui: boolean) => {
    const chapitreIds = oui ? [...objectif, id] : objectif.filter((c) => c !== id);
    setObjectif(chapitreIds);
    enregistreur.programmer({ type: 'mettre', magasin: 'parametres', valeur: { id: 'objectif', chapitreIds } as Objectif });
  };
  // Un seul chapitre à suivre : rien à replier.
  const nombreChapitres = suivi.catalogue.matieres.flatMap((m) => m.chapitres).filter((c) => c.notions.length > 0).length;
  return suivi.catalogue.matieres.map((matiere) => {
    const chapitres = matiere.chapitres.filter((c) => c.notions.length > 0);
    return (
      <section key={matiere.id} className="matiere">
        <h2>
          <span className="etiquette-niveau">{matiere.niveau}</span> {matiere.titre}
        </h2>
        {chapitres.map((chapitre) => (
          <section key={chapitre.id} className="progression-chapitre">
            <details className="progression-volet" open={suivi.objectif.includes(chapitre.id) || nombreChapitres === 1}>
              <summary>
                <h3>
                  {chapitre.numero}. {chapitre.titre}
                </h3>
                <Resume chapitre={chapitre} etats={etats} />
              </summary>
              <label className="option">
                <input type="checkbox" checked={objectif.includes(chapitre.id)} onChange={(e) => viser(chapitre.id, e.target.checked)} />
                <span>Ce chapitre fait partie de mon objectif actuel</span>
              </label>
              {chapitre.notions.map((notion) => (
                <LigneNotion key={notion.id} notion={notion} chemin={`/cours/${matiere.id}/${chapitre.id}?vers=${notion.id}`} etat={etats.get(notion.id) ?? 'nonEtudiee'} changer={(e) => evaluer(notion.id, e)} suivi={suivi} />
              ))}
            </details>
          </section>
        ))}
        {chapitres.length < matiere.chapitres.length && <p className="discret">Les autres chapitres s'ajouteront ici quand leurs explications seront rédigées.</p>}
      </section>
    );
  });
}

function Resume({ chapitre, etats }: { chapitre: Chapitre; etats: Map<string, Etat> }) {
  const nombres = ETATS.map(([etat, nom]) => ({ nom, n: chapitre.notions.filter((notion) => (etats.get(notion.id) ?? 'nonEtudiee') === etat).length })).filter((e) => e.n > 0);
  return <span className="discret">{nombres.map((e) => `${e.nom} : ${e.n}`).join(' · ')}</span>;
}

function LigneNotion({ notion, chemin, etat, changer, suivi }: { notion: Notion; chemin: string; etat: Etat; changer: (etat: Etat) => void; suivi: Suivi }) {
  const resultat = resultatDeNotion(notion, suivi.resultats);
  return (
    <div className="progression-notion">
      <span className="exercice-texte">
        <Link to={chemin}>{notion.titre}</Link>
        <small>{resultat ? decrire(resultat) : 'Pas encore pratiquée dans un exercice'}</small>
      </span>
      <select aria-label={`Mon avis sur : ${notion.titre}`} value={etat} onChange={(e) => changer(e.target.value as Etat)}>
        {ETATS.map(([id, nom]) => (
          <option key={id} value={id}>
            {nom}
          </option>
        ))}
      </select>
      {notion.competences.some((c) => suivi.resultats.has(c.id)) && (
        <details>
          <summary>Détail par compétence</summary>
          <ul className="cours-liste">
            {notion.competences.map((c) => (
              <li key={c.id}>
                {c.intitule} : {suivi.resultats.has(c.id) ? decrire(suivi.resultats.get(c.id)!).toLowerCase() : 'pas encore pratiquée'}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function decrire({ justes, total, avecAide }: Resultat) {
  return `Derniers essais : ${justes} ${justes > 1 ? 'éléments justes' : 'élément juste'} sur ${total}${avecAide ? ', avec de l’aide' : ''}`;
}
