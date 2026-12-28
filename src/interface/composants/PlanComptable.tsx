import { useDeferredValue, useId, useMemo, useState } from 'react';
import { useDonnees } from '../../coordination/useDonnees';
import type { CompteDeCours } from '../../contenu/types';
import {
  ancetres,
  chargerPlanComptable,
  chercherComptes,
  classeDe,
  compteDeRattachement,
  type Compte,
  type PlanComptable as Plan,
} from '../../metier/planComptable';
import { dateCourte } from '../texte';
import { Message } from './Message';

/** Plan comptable consultable. Réutilisé en fenêtre flottante dans le bureau numérique (phases 3 et 4). */
export function PlanComptable({ comptesDeCours }: { comptesDeCours: CompteDeCours[] }) {
  const { etat, valeur: plan } = useDonnees(chargerPlanComptable, []);
  if (etat.statut === 'erreur') return <Message type="erreur">Le plan comptable n'a pas pu être chargé. Recharge la page.</Message>;
  if (!plan) return <p role="status">Ouverture du plan comptable…</p>;
  return <Consultation plan={plan} comptesDeCours={comptesDeCours} />;
}

function Consultation({ plan, comptesDeCours }: { plan: Plan; comptesDeCours: CompteDeCours[] }) {
  const id = useId();
  const [saisie, setSaisie] = useState('');
  const [classe, setClasse] = useState('1');
  const recherche = useDeferredValue(saisie.trim());
  const classes = useMemo(() => plan.comptes.filter((compte) => compte.numero.length === 1), [plan]);
  const resultats = useMemo(
    () => (recherche ? chercherComptes(plan.comptes, recherche) : plan.comptes.filter((compte) => classeDe(compte) === classe)),
    [plan, recherche, classe],
  );
  const duCours = recherche ? chercherComptes(comptesDeCours, recherche) : comptesDeCours.filter((c) => c.numero[0] === classe);
  const rattachement = recherche && resultats.length === 0 ? compteDeRattachement(plan.comptes, recherche) : undefined;
  const notes = [...new Set(resultats.flatMap((compte) => compte.notes ?? []))].sort((a, b) => a - b);

  return (
    <div className="plan">
      <div className="champ">
        <label htmlFor={`${id}-recherche`}>Rechercher un numéro ou un intitulé</label>
        <input id={`${id}-recherche`} type="search" autoComplete="off" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      </div>
      {!recherche && (
        <div className="champ">
          <label htmlFor={`${id}-classe`}>Classe</label>
          <select id={`${id}-classe`} value={classe} onChange={(e) => setClasse(e.target.value)}>
            {classes.map((compte) => (
              <option key={compte.numero} value={compte.numero}>
                {compte.numero}. {compte.intitule}
              </option>
            ))}
          </select>
        </div>
      )}
      <p role="status" className={recherche ? 'discret' : 'visuellement-cache'}>
        {resultats.length === 0 ? 'Aucun compte trouvé dans le PCMN.' : `${resultats.length} ${resultats.length > 1 ? 'comptes' : 'compte'}`}
      </p>
      {rattachement && (
        <p>
          Le numéro {recherche} ne figure pas dans le plan minimum. Une entreprise peut créer cette subdivision à partir du compte{' '}
          <strong>
            {rattachement.numero} {rattachement.intitule}
          </strong>
          .
        </p>
      )}
      {resultats.length > 0 && (
        <ul className="plan-liste">
          {resultats.map((compte, rang) => (
            <Ligne key={`${compte.numero}-${rang}`} compte={compte} plan={plan} contexte={!!recherche} />
          ))}
        </ul>
      )}
      {duCours.length > 0 && (
        <section className="bloc">
          <h2>Comptes propres à ton cours</h2>
          <p className="discret">Ces subdivisions viennent de tes fichiers de cours. Elles ne font pas partie du plan légal.</p>
          <ul className="plan-liste">
            {duCours.map((compte) => (
              <li key={compte.numero} className="plan-compte">
                <span className="plan-numero">{compte.numero}</span>
                <span>{compte.intitule}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {notes.length > 0 && (
        <details className="plan-notes">
          <summary>Notes du texte officiel ({notes.length})</summary>
          <dl>
            {notes.map((note) => (
              <div key={note}>
                <dt>({note})</dt>
                <dd>{plan.notes[note]}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="discret source">
        Source :{' '}
        <a href={plan.url} target="_blank" rel="noreferrer">
          {plan.editeur}
        </a>
        , {plan.base}. Texte coordonné au {dateCourte(plan.coordonneLe)}, vérifié le {dateCourte(plan.verifieLe)}. Les numéros sans
        intitulé sont repris tels que publiés.
      </p>
    </div>
  );
}

function Ligne({ compte, plan, contexte }: { compte: Compte; plan: Plan; contexte: boolean }) {
  const parents = ancetres(plan.comptes, compte);
  return (
    <li className={`plan-compte niveau-${contexte ? 'recherche' : Math.min(parents.length, 4)}`}>
      <span className="plan-numero">{compte.numero.replace('...', '…')}</span>
      <span>
        {compte.intitule || <em className="discret">Sans intitulé dans le texte publié</em>}
        {compte.notes && <sup> ({compte.notes.join(', ')})</sup>}
        {contexte && parents.length > 0 && (
          <small>{parents.map((parent) => `${parent.numero} ${parent.intitule}`.trim()).join(' › ')}</small>
        )}
      </span>
    </li>
  );
}
