/** Éléments comptables modifiables. Ils ne calculent rien et ne corrigent rien : l'étudiant garde la main. */
import { Fragment, useState, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { COLONNES, differenceBilan, ligneBilan, ligneCompte, ROLES } from '../../metier/bureau/contenu';
import type { Bilan, Colonne, CompteT, ElementBureau, Fiche, Journal, LigneBilan, LigneCompte, RoleColonne, RoleConnu, TableauReponses, ZoneTexte } from '../../metier/bureau/types';
import type { Question } from '../../metier/exercices/types';
import { ecrireMontant, euros, lireMontant, valeur } from '../../metier/montants';

export type Modifier<E extends ElementBureau> = (changements: Partial<E>, cle?: string) => void;
interface Props<E extends ElementBureau> {
  element: E;
  lectureSeule: boolean;
  modifier: Modifier<E>;
  /** Commandes de l'élément sélectionné, affichées dans sa barre. */
  barre: (commandes: ReactNode) => ReactNode;
}

/** Case d'un tableau : Entrée et les flèches passent d'une ligne à l'autre, comme dans un cahier de comptes. */
function Case({ l, c, ecrire, ...reste }: { l: number; c: string; ecrire: (texte: string) => void } & InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" autoComplete="off" spellCheck={false} data-l={l} data-c={c} {...reste} onChange={(e) => ecrire(e.target.value)} />;
}
function CaseMontant(props: Parameters<typeof Case>[0]) {
  const montant = lireMontant(String(props.value ?? ''));
  const illisible = Number.isNaN(montant);
  return (
    <Case
      {...props}
      className="montant"
      inputMode="decimal"
      aria-invalid={illisible || undefined}
      title={illisible ? "Ce texte n'est pas un montant." : undefined}
      onBlur={() => {
        // Simple mise en forme : 1500 devient 1 500,00.
        if (montant !== null && !illisible && ecrireMontant(montant) !== props.value) props.ecrire(ecrireMontant(montant));
      }}
    />
  );
}

export function naviguerDansTableau(e: KeyboardEvent<HTMLElement>, surDerniereLigne?: () => void) {
  const cible = e.target as HTMLElement;
  const { l, c } = cible.dataset;
  if (l === undefined || !c || cible.tagName !== 'INPUT') return;
  const pas = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' || e.key === 'Enter' ? 1 : 0;
  if (pas === 0) return;
  e.preventDefault();
  const conteneur = e.currentTarget;
  const aller = () => {
    const suivante = conteneur.querySelector<HTMLInputElement>(`input[data-c="${c}"][data-l="${Number(l) + pas}"]`);
    suivante?.focus();
    suivante?.select();
    return !!suivante;
  };
  if (!aller() && e.key === 'Enter' && surDerniereLigne) {
    surDerniereLigne();
    requestAnimationFrame(aller);
  }
}

/* ---------- Compte en T ---------- */

const TRAITS = { simple: 'double', double: undefined } as const;
export function VueCompteT({ element, lectureSeule, modifier, barre }: Props<CompteT>) {
  const [active, setActive] = useState(-1);
  const rangTrait = active >= 0 && active < element.lignes.length ? active : element.lignes.length - 1;
  const trait = element.lignes[rangTrait]?.trait;
  const nom = [element.numero, element.intitule].filter(Boolean).join(' ') || 'sans nom';
  const ligne = (rang: number, changements: Partial<LigneCompte>) =>
    modifier({ lignes: element.lignes.map((l, i) => (i === rang ? { ...l, ...changements } : l)) }, `lignes${rang}${Object.keys(changements)[0]}`);
  const ajouter = () => modifier({ lignes: [...element.lignes, ligneCompte()] });
  const champ = (cle: 'numero' | 'intitule' | 'totalD' | 'totalC') => ({
    value: element[cle],
    readOnly: lectureSeule,
    ecrire: (texte: string) => modifier({ [cle]: texte }, cle),
  });
  return (
    <div className="compte-t" role="group" aria-label={`Compte en T ${nom}`} onKeyDown={(e) => naviguerDansTableau(e, lectureSeule ? undefined : ajouter)}>
      {barre(
        <>
          <button onClick={ajouter}>Ajouter une ligne</button>
          <button disabled={element.lignes.length <= 1} onClick={() => modifier({ lignes: element.lignes.slice(0, -1) })}>
            Retirer la dernière ligne
          </button>
          <button onClick={() => modifier({ cloture: !element.cloture })}>{element.cloture ? 'Effacer la clôture' : 'Tracer la clôture'}</button>
          <button title="Clôture à la main : trace tes traits, puis écris toi-même le solde et les totaux." onClick={() => modifier({ lignes: element.lignes.map((l, i) => (i === rangTrait ? { ...l, trait: trait ? TRAITS[trait] : 'simple' } : l)) })}>
            {trait === 'simple' ? 'Doubler le trait' : trait === 'double' ? 'Effacer le trait' : active >= 0 ? 'Trait sous cette ligne' : 'Trait sous la dernière ligne'}
          </button>
        </>,
      )}
      <div className="compte-t-titre">
        <span>D</span>
        <Case l={-1} c="numero" {...champ('numero')} aria-label="Numéro du compte" placeholder="N°" className="numero" />
        <Case l={-1} c="intitule" {...champ('intitule')} aria-label="Nom du compte" placeholder="Nom du compte" />
        <span>C</span>
      </div>
      <div className="compte-t-corps" onFocus={(e) => setActive(Number((e.target as HTMLElement).dataset.l ?? -1))}>
        {element.lignes.map((l, i) => (
          <Fragment key={i}>
            <Case l={i} c="refD" className="reference" readOnly={lectureSeule} value={l.refD} ecrire={(refD) => ligne(i, { refD })} aria-label={`Débit, ligne ${i + 1}, numéro d'opération`} />
            <CaseMontant l={i} c="debit" readOnly={lectureSeule} value={l.debit} ecrire={(debit) => ligne(i, { debit })} aria-label={`Débit, ligne ${i + 1}, montant`} />
            <Case l={i} c="refC" className="reference cote-credit" readOnly={lectureSeule} value={l.refC} ecrire={(refC) => ligne(i, { refC })} aria-label={`Crédit, ligne ${i + 1}, numéro d'opération`} />
            <CaseMontant l={i} c="credit" readOnly={lectureSeule} value={l.credit} ecrire={(credit) => ligne(i, { credit })} aria-label={`Crédit, ligne ${i + 1}, montant`} />
            {l.trait && <span className={`compte-t-trait ${l.trait}`} role="img" aria-label={`Trait ${l.trait} sous la ligne ${i + 1}`} />}
          </Fragment>
        ))}
      </div>
      {element.cloture && (
        <div className="compte-t-cloture">
          <CaseMontant l={900} c="debit" {...champ('totalD')} aria-label="Total du débit" placeholder="Total" />
          <CaseMontant l={900} c="credit" {...champ('totalC')} aria-label="Total du crédit" placeholder="Total" />
        </div>
      )}
      <SoldeFinal element={element} lectureSeule={lectureSeule} modifier={modifier as Modifier<CompteT | Fiche>} />
    </div>
  );
}

function SoldeFinal({ element, lectureSeule, modifier }: { element: CompteT | Fiche; lectureSeule: boolean; modifier: Modifier<CompteT | Fiche> }) {
  return (
    <div className="compte-t-solde">
      <select aria-label="Sens du solde" disabled={lectureSeule} value={element.sensSolde} onChange={(e) => modifier({ sensSolde: e.target.value as CompteT['sensSolde'] })}>
        <option value="">Solde</option>
        <option value="SD">SD</option>
        <option value="SC">SC</option>
      </select>
      <CaseMontant l={901} c="solde-final" value={element.solde} readOnly={lectureSeule} ecrire={(solde) => modifier({ solde }, 'solde')} aria-label="Montant du solde" />
    </div>
  );
}

/* ---------- Livre-journal et fiches de comptes ---------- */

type Tableau = Journal | Fiche;
type PropsGrille<E extends Tableau> = Props<E> & { sorte: 'journal' | 'fiche'; enPlus?: ReactNode };
const MONTANTS: RoleColonne[] = ['debit', 'credit'];

/** Tableau à colonnes modifiables : largeur, ordre, titres et hauteur des lignes appartiennent à l'étudiant. */
function Grille<E extends Tableau>({ element, lectureSeule, modifier: changer, barre, sorte, enPlus }: PropsGrille<E>) {
  const [active, setActive] = useState(-1);
  const modifier = changer as Modifier<Tableau>;
  const { colonnes, lignes, hauteurLigne = 26 } = element;
  const total = colonnes.reduce((t, c) => t + c.largeur, 0);
  const inserer = (rang: number) => modifier({ lignes: [...lignes.slice(0, rang), {}, ...lignes.slice(rang)] });
  const ecrire = (rang: number, role: RoleColonne) => (texte: string) =>
    modifier({ lignes: lignes.map((l, i) => (i === rang ? { ...l, [role]: texte } : l)) }, `lignes${rang}${role}`);
  const surColonne = (role: RoleColonne, changements: Partial<Colonne>, cle?: string) =>
    modifier({ colonnes: colonnes.map((c) => (c.role === role ? { ...c, ...changements } : c)) }, cle);
  const elargir = (c: Colonne, facteur: number) => surColonne(c.role, { largeur: Math.min(420, Math.max(30, Math.round(c.largeur * facteur))) }, `largeur${c.role}`);
  const deplacer = (rang: number, decalage: 1 | -1) => {
    const suite = [...colonnes];
    [suite[rang], suite[rang + decalage]] = [suite[rang + decalage]!, suite[rang]!];
    modifier({ colonnes: suite });
  };
  const absentes = ROLES[sorte].filter((r) => !colonnes.some((c) => c.role === r));
  const ajouterColonne = (choix: string) => {
    const nouvelle: Colonne = choix === 'libre' ? { role: `libre:${crypto.randomUUID().slice(0, 8)}`, titre: 'Nouvelle colonne', largeur: 110 } : COLONNES[choix as RoleConnu];
    modifier({ colonnes: [...colonnes, nouvelle] });
  };
  const nom = (c: Colonne) => c.titre.trim() || 'sans titre';
  return (
    <div className="grille" onKeyDown={(e) => naviguerDansTableau(e, lectureSeule ? undefined : () => inserer(lignes.length))}>
      {barre(
        <>
          <button onClick={() => inserer(active >= 0 ? active + 1 : lignes.length)}>Ajouter une ligne{active >= 0 && ' en dessous'}</button>
          <button disabled={lignes.length <= 1} onClick={() => modifier({ lignes: lignes.filter((_, i) => i !== (active >= 0 && active < lignes.length ? active : lignes.length - 1)) })}>
            Retirer {active >= 0 ? 'cette ligne' : 'la dernière ligne'}
          </button>
          <span className="reglage">
            Lignes
            <button aria-label="Diminuer la hauteur des lignes" disabled={hauteurLigne <= 22} onClick={() => modifier({ hauteurLigne: hauteurLigne - 4 }, 'hauteur')}>
              −
            </button>
            <button aria-label="Augmenter la hauteur des lignes" disabled={hauteurLigne >= 62} onClick={() => modifier({ hauteurLigne: hauteurLigne + 4 }, 'hauteur')}>
              +
            </button>
          </span>
          <details>
            <summary>Colonnes</summary>
            <div className="menu-colonnes">
              <ul>
                {colonnes.map((c, i) => (
                  <li key={c.role}>
                    <input type="text" aria-label={`Titre de la colonne ${i + 1}`} value={c.titre} maxLength={40} onChange={(e) => surColonne(c.role, { titre: e.target.value }, `titre${c.role}`)} />
                    <button aria-label={`Placer avant : ${nom(c)}`} disabled={i === 0} onClick={() => deplacer(i, -1)}>
                      ←
                    </button>
                    <button aria-label={`Placer après : ${nom(c)}`} disabled={i === colonnes.length - 1} onClick={() => deplacer(i, 1)}>
                      →
                    </button>
                    <button aria-label={`Rétrécir la colonne ${nom(c)}`} onClick={() => elargir(c, 0.85)}>
                      −
                    </button>
                    <button aria-label={`Élargir la colonne ${nom(c)}`} onClick={() => elargir(c, 1.18)}>
                      +
                    </button>
                    <button aria-label={`Retirer la colonne ${nom(c)}`} disabled={colonnes.length === 1} onClick={() => modifier({ colonnes: colonnes.filter((x) => x.role !== c.role) })}>
                      Retirer
                    </button>
                  </li>
                ))}
              </ul>
              <select aria-label="Ajouter une colonne" value="" onChange={(e) => ajouterColonne(e.target.value)}>
                <option value="">Ajouter une colonne…</option>
                {absentes.map((r) => (
                  <option key={r} value={r}>
                    {COLONNES[r].titre}
                  </option>
                ))}
                <option value="libre">Colonne libre</option>
              </select>
            </div>
          </details>
          {enPlus}
        </>,
      )}
      <table style={{ '--ligne': `${hauteurLigne}px` } as CSSProperties}>
        <colgroup>
          {colonnes.map((c) => (
            <col key={c.role} style={{ width: `${(100 * c.largeur) / total}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th key={c.role} scope="col">
                {c.titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne, i) => (
            <tr key={i} onFocus={() => setActive(i)}>
              {colonnes.map(({ role, titre }) => {
                const Champ = MONTANTS.includes(role) ? CaseMontant : Case;
                return (
                  <td key={role}>
                    <Champ l={i} c={role} className={role === 'solde' ? 'montant' : undefined} readOnly={lectureSeule} value={ligne[role] ?? ''} ecrire={ecrire(i, role)} aria-label={`${titre}, ligne ${i + 1}`} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VueJournal(props: Props<Journal> & { garderModele?: (nom: string, journal: Journal) => void }) {
  const { element, lectureSeule, modifier, garderModele } = props;
  const [nom, setNom] = useState('');
  const [garde, setGarde] = useState('');
  return (
    <div className="journal">
      <input className="titre-element" type="text" aria-label="Titre du journal" placeholder={lectureSeule ? undefined : 'Titre du journal'} readOnly={lectureSeule} value={element.titre} onChange={(e) => modifier({ titre: e.target.value }, 'titre')} />
      <Grille
        {...props}
        sorte="journal"
        enPlus={
          garderModele && (
            <details>
              <summary>Garder comme modèle</summary>
              <form
                className="menu-colonnes"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nom.trim()) return;
                  garderModele(nom.trim(), element);
                  setGarde(`« ${nom.trim()} » est ajouté à tes modèles.`);
                  setNom('');
                }}
              >
                <label>
                  Nom du modèle <input type="text" value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
                </label>
                <button type="submit" disabled={!nom.trim()}>
                  Garder ce modèle
                </button>
                <small>{garde || "La présentation est gardée, sans les écritures."}</small>
              </form>
            </details>
          )
        }
      />
    </div>
  );
}

export function VueFiche(props: Props<Fiche>) {
  const { element, lectureSeule, modifier } = props;
  const nom = [element.numero, element.intitule].filter(Boolean).join(' ') || 'sans nom';
  return (
    <div className="fiche-compte" role="group" aria-label={`Fiche du compte ${nom}`}>
      <div className="fiche-compte-titre">
        <Case l={-1} c="numero" readOnly={lectureSeule} value={element.numero} ecrire={(numero) => modifier({ numero }, 'numero')} aria-label="Numéro du compte" placeholder="N°" className="numero" />
        <Case l={-1} c="intitule" readOnly={lectureSeule} value={element.intitule} ecrire={(intitule) => modifier({ intitule }, 'intitule')} aria-label="Nom du compte" placeholder="Nom du compte" />
      </div>
      <Grille {...props} sorte="fiche" />
      <SoldeFinal element={element} lectureSeule={lectureSeule} modifier={modifier as Modifier<CompteT | Fiche>} />
    </div>
  );
}

/* ---------- Bilan ---------- */

type Cote = 'actif' | 'passif';
export function VueBilan({ element, lectureSeule, modifier, barre, equilibre }: Props<Bilan> & { equilibre: boolean }) {
  const [active, setActive] = useState<{ cote: Cote; rang: number }>({ cote: 'actif', rang: -1 });
  const [verdict, setVerdict] = useState('');
  const changer = (cote: Cote, lignes: LigneBilan[], cle?: string) => {
    setVerdict('');
    modifier({ [cote]: lignes }, cle);
  };
  const deplacer = (decalage: 1 | -1) => {
    const lignes = [...element[active.cote]];
    const rang = active.rang + decalage;
    [lignes[active.rang], lignes[rang]] = [lignes[rang]!, lignes[active.rang]!];
    changer(active.cote, lignes);
    setActive({ ...active, rang });
  };
  const largeurMontant = element.largeurMontant ?? 104;
  const ajouter = (genre: LigneBilan['genre']) => {
    const lignes = element[active.cote];
    const fin = lignes.findIndex((l) => l.genre === 'total');
    const rang = active.rang >= 0 && lignes[active.rang]?.genre !== 'total' ? active.rang + 1 : fin < 0 ? lignes.length : fin;
    changer(active.cote, [...lignes.slice(0, rang), ligneBilan(genre, genre === 'total' ? 'Total' : ''), ...lignes.slice(rang)]);
  };
  const courante = element[active.cote][active.rang];
  return (
    <div className="bilan-libre" onKeyDown={(e) => naviguerDansTableau(e)}>
      {barre(
        <>
          <button onClick={() => ajouter('poste')}>Ajouter un poste ({active.cote})</button>
          <button onClick={() => ajouter('rubrique')}>Ajouter une rubrique ({active.cote})</button>
          {!element[active.cote].some((l) => l.genre === 'total') && <button onClick={() => ajouter('total')}>Ajouter un total ({active.cote})</button>}
          <button disabled={!courante || active.rang === 0} onClick={() => deplacer(-1)}>
            Monter
          </button>
          <button disabled={!courante || active.rang >= element[active.cote].length - 1} onClick={() => deplacer(1)}>
            Descendre
          </button>
          <button disabled={!courante || element[active.cote].length <= 1} onClick={() => changer(active.cote, element[active.cote].filter((_, i) => i !== active.rang))}>
            Retirer la ligne
          </button>
          <span className="reglage">
            Montants
            <button aria-label="Rétrécir la colonne des montants" disabled={largeurMontant <= 74} onClick={() => modifier({ largeurMontant: largeurMontant - 10 }, 'montants')}>
              −
            </button>
            <button aria-label="Élargir la colonne des montants" disabled={largeurMontant >= 174} onClick={() => modifier({ largeurMontant: largeurMontant + 10 }, 'montants')}>
              +
            </button>
          </span>
          {equilibre && (
            <button
              onClick={() => {
                const ecart = differenceBilan(element, valeur);
                setVerdict(ecart === 0 ? 'Le bilan est équilibré.' : `Le bilan présente une différence de ${euros(Math.abs(ecart))}.`);
              }}
            >
              Vérifier l'équilibre
            </button>
          )}
        </>,
      )}
      <input className="titre-element" type="text" aria-label="Titre du bilan" placeholder={lectureSeule ? undefined : 'Titre du bilan'} readOnly={lectureSeule} value={element.titre} onChange={(e) => modifier({ titre: e.target.value }, 'titre')} />
      <div className="bilan-libre-cotes" style={{ '--montants': `${largeurMontant}px` } as CSSProperties}>
        {(['actif', 'passif'] as const).map((cote) => (
          <div key={cote} role="group" aria-label={cote === 'actif' ? 'Actif' : 'Passif'}>
            <input
              className="bilan-libre-nom"
              type="text"
              aria-label={`Titre du côté ${cote}`}
              readOnly={lectureSeule}
              value={(cote === 'actif' ? element.titreActif : element.titrePassif) ?? (cote === 'actif' ? 'Actif' : 'Passif')}
              onChange={(e) => modifier({ [cote === 'actif' ? 'titreActif' : 'titrePassif']: e.target.value }, `titre-${cote}`)}
            />
            {element[cote].map((ligne, i) => {
              const ecrire = (cle: 'intitule' | 'montant') => (texte: string) =>
                changer(cote, element[cote].map((l, j) => (i === j ? { ...l, [cle]: texte } : l)), `${cote}${i}${cle}`);
              const quoi = { rubrique: 'Rubrique', poste: 'Poste', total: 'Total' }[ligne.genre];
              return (
                <div key={i} className={`bilan-libre-ligne ${ligne.genre}`} onFocus={() => setActive({ cote, rang: i })}>
                  <Case l={i} c={`${cote}-intitule`} readOnly={lectureSeule} value={ligne.intitule} ecrire={ecrire('intitule')} aria-label={`${quoi}, ligne ${i + 1}, ${cote}`} placeholder={ligne.genre === 'rubrique' && !lectureSeule ? 'Titre de rubrique' : undefined} />
                  <CaseMontant l={i} c={`${cote}-montant`} readOnly={lectureSeule} value={ligne.montant} ecrire={ecrire('montant')} aria-label={`Montant, ligne ${i + 1}, ${cote}`} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {verdict && (
        <p className="verdict" role="status">
          {verdict}
        </p>
      )}
    </div>
  );
}

/* ---------- Tableau de réponses et zone de texte ---------- */

export function VueReponses({ element, lectureSeule, modifier, barre, questions }: Props<TableauReponses> & { questions: Question[] }) {
  const ecrire = (id: string) => (texte: string) => modifier({ valeurs: { ...element.valeurs, [id]: texte } }, id);
  return (
    <div className="reponses" onKeyDown={(e) => naviguerDansTableau(e)}>
      {barre(null)}
      <p className="titre-element">Mes réponses</p>
      <table>
        <tbody>
          {questions.map((q, i) => (
            <tr key={q.id}>
              <th scope="row">{q.intitule}</th>
              <td>
                {q.choix ? (
                  <select aria-label={q.intitule} disabled={lectureSeule} value={element.valeurs[q.id] ?? ''} onChange={(e) => ecrire(q.id)(e.target.value)}>
                    <option value="">Choisis…</option>
                    {q.choix.map((choix) => (
                      <option key={choix}>{choix}</option>
                    ))}
                  </select>
                ) : typeof q.attendu === 'number' ? (
                  <CaseMontant l={i} c="reponse" readOnly={lectureSeule} value={element.valeurs[q.id] ?? ''} ecrire={ecrire(q.id)} aria-label={q.intitule} placeholder="Montant" />
                ) : (
                  <Case l={i} c="reponse" readOnly={lectureSeule} value={element.valeurs[q.id] ?? ''} ecrire={ecrire(q.id)} aria-label={q.intitule} placeholder="Ta réponse" />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VueTexte({ element, lectureSeule, modifier, barre }: Props<ZoneTexte>) {
  return (
    <div className="zone-texte">
      {barre(null)}
      <textarea
        aria-label="Zone de texte"
        placeholder="Écris ici…"
        readOnly={lectureSeule}
        rows={Math.max(2, element.texte.split('\n').length)}
        value={element.texte}
        onChange={(e) => modifier({ texte: e.target.value }, 'texte')}
      />
    </div>
  );
}
