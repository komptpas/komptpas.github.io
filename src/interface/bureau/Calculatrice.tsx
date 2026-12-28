/** Calculatrice du bureau. Un résultat ne va sur la feuille que si l'étudiant l'y place lui-même. */
import { useRef, useState } from 'react';
import { calculerTva, ecrireNombre, evaluer, TAUX_TVA, type CalculTva } from '../../metier/calculatrice';

export interface EtatCalculatrice {
  saisie: string;
  historique: { calcul: string; resultat: number }[];
}
export const CALCULATRICE_VIDE: EtatCalculatrice = { saisie: '', historique: [] };
const HISTORIQUE_MAX = 60;

const TOUCHES = ['(', ')', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', ',', '√', '²'];
const NOMS_TOUCHES: Record<string, string> = { '÷': 'Diviser', '×': 'Multiplier', '-': 'Soustraire', '+': 'Additionner', '%': 'Pour cent', '√': 'Racine carrée', '²': 'Au carré', ',': 'Virgule', '(': 'Ouvrir la parenthèse', ')': 'Fermer la parenthèse' };
const TVA: [CalculTva, string, string][] = [
  ['ajouter', 'Ajouter la TVA', '+ TVA'],
  ['retirer', 'Retirer la TVA', 'hors TVA'],
  ['seule', 'TVA seule', 'TVA seule'],
];

interface Props {
  etat: EtatCalculatrice;
  changer: (etat: EtatCalculatrice) => void;
  /** Absent en lecture seule. */
  inserer?: (texte: string) => void;
}
export function Calculatrice({ etat, changer, inserer }: Props) {
  const { saisie, historique } = etat;
  const [taux, setTaux] = useState<number>(TAUX_TVA[0]);
  const [erreur, setErreur] = useState('');
  const champ = useRef<HTMLInputElement>(null);
  const apercu = evaluer(saisie);

  const ecrire = (texte: string) => {
    setErreur('');
    changer({ ...etat, saisie: texte });
  };
  const taper = (touche: string) => {
    const [debut, fin] = [champ.current?.selectionStart ?? saisie.length, champ.current?.selectionEnd ?? saisie.length];
    ecrire(saisie.slice(0, debut) + touche + saisie.slice(fin));
    requestAnimationFrame(() => champ.current?.setSelectionRange(debut + 1, debut + 1));
  };
  const retenir = (calcul: string, resultat: number) => {
    setErreur('');
    changer({ saisie: ecrireNombre(resultat), historique: [{ calcul, resultat }, ...historique].slice(0, HISTORIQUE_MAX) });
  };
  const calculer = () => {
    if (!saisie.trim()) return;
    if (apercu === null) setErreur('Ce calcul est incomplet ou impossible.');
    else retenir(saisie.trim(), apercu);
  };
  const tva = (calcul: CalculTva, nom: string) => {
    if (apercu === null) return setErreur("Écris d'abord un montant.");
    retenir(`${ecrireNombre(apercu)} ${nom} ${taux} %`, calculerTva(apercu, taux, calcul));
  };
  return (
    <div className="calculatrice">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          calculer();
        }}
      >
        <input ref={champ} type="text" inputMode="decimal" autoComplete="off" aria-label="Calcul" placeholder="0" autoFocus value={saisie} onChange={(e) => ecrire(e.target.value)} onFocus={() => champ.current?.setSelectionRange(saisie.length, saisie.length)} />
        <p className="calculatrice-resultat" role="status">
          {erreur || (apercu !== null && ecrireNombre(apercu) !== saisie.trim() ? `= ${ecrireNombre(apercu)}` : '\u00a0')}
        </p>
        <div className="calculatrice-touches">
          <button type="button" onClick={() => ecrire('')}>
            C
          </button>
          <button type="button" className="large" aria-label="Effacer le dernier caractère" onClick={() => ecrire(saisie.slice(0, -1))}>
            Effacer
          </button>
          <button type="submit" className="egal" aria-label="Calculer">
            =
          </button>
          {TOUCHES.map((t) => (
            <button key={t} type="button" aria-label={NOMS_TOUCHES[t]} onClick={() => taper(t)}>
              {t === '-' ? '−' : t === '²' ? 'x²' : t}
            </button>
          ))}
        </div>
      </form>
      <fieldset className="calculatrice-tva">
        <legend>TVA</legend>
        <select aria-label="Taux de TVA" value={taux} onChange={(e) => setTaux(Number(e.target.value))}>
          {TAUX_TVA.map((t) => (
            <option key={t} value={t}>
              {t} %
            </option>
          ))}
        </select>
        {TVA.map(([calcul, titre, nom]) => (
          <button key={calcul} onClick={() => tva(calcul, nom)}>
            {titre}
          </button>
        ))}
      </fieldset>
      {inserer && (
        <button className="bouton" disabled={apercu === null} onClick={() => apercu !== null && inserer(ecrireNombre(apercu))}>
          Placer le résultat sur la feuille
        </button>
      )}
      {historique.length > 0 && (
        <section aria-label="Historique des calculs">
          <h3>Historique</h3>
          <ul className="calculatrice-historique">
            {historique.map((h, i) => (
              <li key={historique.length - i}>
                <button title="Reprendre ce résultat" onClick={() => ecrire(ecrireNombre(h.resultat))}>
                  <span>{h.calcul}</span> <strong>= {ecrireNombre(h.resultat)}</strong>
                </button>
              </li>
            ))}
          </ul>
          <button className="bouton-lien" onClick={() => changer({ ...etat, historique: [] })}>
            Vider l'historique
          </button>
        </section>
      )}
    </div>
  );
}
