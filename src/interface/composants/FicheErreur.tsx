import type { ReactNode } from 'react';
import { NATURES, type Constat } from '../../metier/correction/types';

const SUIVANTES = ['Voir un indice', 'Voir la méthode', 'Voir la solution'] as const;

/** Une erreur expliquée par étapes : diagnostic, indice, méthode, puis solution. */
export function FicheErreur({ constat, etape, avancer, premiere, suite, children }: { constat: Constat; etape: number; avancer?: (etape: number) => void; premiere?: boolean; suite?: ReactNode; children?: ReactNode }) {
  return (
    <article className="fiche-erreur">
      <h3>{constat.element}</h3>
      <p className="fiche-nature">
        {NATURES[constat.nature]}
        {!constat.certaine && <span className="discret"> (cause probable)</span>}
        {premiere && <strong> · Commence par celle-ci</strong>}
      </p>
      <dl className="fiche-reponses">
        <dt>Ta réponse</dt>
        <dd>{constat.reponse}</dd>
        {etape >= 3 && (
          <>
            <dt>Réponse attendue</dt>
            <dd>{constat.attendue}</dd>
          </>
        )}
      </dl>
      <div className="fiche-etapes" aria-live="polite">
        {etape >= 1 && (
          <p>
            <strong>Indice :</strong> {constat.indice}
          </p>
        )}
        {etape >= 2 && (
          <>
            <p>
              <strong>Règle :</strong> {constat.regle}
            </p>
            <p>
              <strong>Méthode :</strong> {constat.methode}
            </p>
          </>
        )}
        {etape >= 3 && (
          <p>
            <strong>Pourquoi :</strong> {constat.explication}
          </p>
        )}
        {constat.consequences.length > 0 && (
          <div>
            <p>
              <strong>Conséquences de cette erreur</strong> (non comptées comme de nouvelles erreurs) :
            </p>
            <ul className="cours-liste">
              {constat.consequences.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="actions">
        {avancer && etape < 3 && (
          <button className="bouton" onClick={() => avancer(etape + 1)}>
            {SUIVANTES[etape]}
          </button>
        )}
        {avancer && etape < 2 && (
          <button className="bouton-lien" onClick={() => avancer(3)}>
            Voir directement la solution
          </button>
        )}
        {children}
      </div>
      {suite}
    </article>
  );
}
