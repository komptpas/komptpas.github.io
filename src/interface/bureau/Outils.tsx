/** Panneaux du bureau ouverts à la demande : outils, documents et barre rapide. */
import { useState, type ReactNode } from 'react';
import type { Annexe } from '../../contenu/types';
import type { DocumentImporte, OutilRapide } from '../../donnees/modeles';
import { MODELES_JOURNAL, type Creation } from '../../metier/bureau/contenu';
import { COULEURS, EPAISSEURS, type Crayon } from '../../metier/bureau/dessin';
import type { Couleur, ModeleJournal } from '../../metier/bureau/types';
import { Icone, type NomIcone } from '../composants/Icone';
import type { Outil } from './Calque';
import { cleAnnexe, clePdf } from './Documents';
import { estMac } from '../appareil';
import { LETTRES, raccourcisGeneraux } from './raccourcis';

/** Outils gardés en main, jusqu'à ce qu'on les pose. */
export const OUTILS_MAIN: [Outil, string, NomIcone][] = [
  ['selection', 'Sélectionner et déplacer', 'selection'],
  ['main', 'Déplacer la vue', 'main'],
  ['stylo', 'Stylo', 'exercices'],
  ['surligneur', 'Surligneur', 'surligneur'],
  ['gomme', 'Gomme', 'gomme'],
  ['trait', 'Trait', 'trait'],
  ['fleche', 'Flèche', 'flecheDessin'],
  ['rectangle', 'Rectangle', 'rectangle'],
  ['ellipse', 'Ellipse', 'ellipse'],
];
export const RAPIDES: Record<OutilRapide, [string, NomIcone]> = {
  ...(Object.fromEntries(OUTILS_MAIN.map(([id, nom, icone]) => [id, [nom, icone]])) as Record<Outil, [string, NomIcone]>),
  compteT: ['Compte en T', 'compteT'],
  fiche: ['Fiche de compte', 'plan'],
  journal: ['Livre-journal', 'journal'],
  bilanSimple: ['Bilan simple', 'bilan'],
  texte: ['Zone de texte', 'texte'],
  calculatrice: ['Calculatrice', 'calculatrice'],
};

export function Panneau({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  return (
    <aside className="bureau-outils" aria-label={titre}>
      <div className="fenetre-barre">
        <h2>{titre}</h2>
        <button className="bouton-icone" aria-label={`Fermer : ${titre}`} onClick={fermer}>
          <Icone nom="fermer" />
        </button>
      </div>
      {children}
    </aside>
  );
}

export interface PropsOutils {
  fermer: () => void;
  outil?: Outil;
  prendre: (outil: Outil) => void;
  creer: (creation: Creation, nombre?: number, modele?: ModeleJournal) => void;
  modeles: ModeleJournal[];
  retirerModele: (id: string) => void;
  reponses: boolean;
  nouvellePage: () => void;
  aligner: () => void;
  fiches: () => void;
  imprimer: () => void;
  raccourcis: () => void;
  calculatrice?: () => void;
  plan?: () => void;
}
export function Outils(p: PropsOutils) {
  const [nombre, setNombre] = useState(6);
  const outil = (texte: ReactNode, action: () => void, actif?: boolean) => (
    <button
      className="outil"
      aria-pressed={actif}
      onClick={() => {
        action();
        // Quand le panneau cache la feuille, il se referme après chaque choix.
        if (window.innerWidth < 1600) p.fermer();
      }}
    >
      {texte}
    </button>
  );
  return (
    <Panneau titre="Outils" fermer={p.fermer}>
      <h3>Comptes</h3>
      {outil('Compte en T', () => p.creer('compteT'))}
      <div className="outil-serie">
        {outil('Série de comptes en T', () => p.creer('compteT', Math.min(Math.max(nombre || 1, 1), 24)))}
        <input type="number" min={1} max={24} aria-label="Nombre de comptes" value={nombre || ''} onChange={(e) => setNombre(Number(e.target.value))} />
      </div>
      {outil('Aligner les comptes de la feuille', p.aligner)}
      {outil('Fiche de compte (grand livre)', () => p.creer('fiche'))}
      {outil(
        <>
          Fiches à partir de mes comptes en T
          <small>Reprend le numéro et le nom, jamais les montants.</small>
        </>,
        p.fiches,
      )}
      <h3>Journaux</h3>
      {MODELES_JOURNAL.map((m) => (
        <span key={m.id} className="outil-ligne">
          {outil(m.id === 'classique' ? 'Livre-journal' : m.nom, () => p.creer('journal', 1, m))}
        </span>
      ))}
      {p.modeles.map((m) => (
        <span key={m.id} className="outil-ligne">
          {outil(
            <>
              {m.nom} <small>Mon modèle</small>
            </>,
            () => p.creer('journal', 1, m),
          )}
          <button className="bouton-icone" aria-label={`Retirer le modèle ${m.nom}`} onClick={() => p.retirerModele(m.id)}>
            <Icone nom="corbeille" />
          </button>
        </span>
      ))}
      <h3>Bilans et réponses</h3>
      {outil('Bilan simple', () => p.creer('bilanSimple'))}
      {outil('Bilan détaillé, avec rubriques', () => p.creer('bilanDetaille'))}
      {outil('Bilan libre, à construire', () => p.creer('bilanLibre'))}
      {p.reponses && outil('Tableau de réponses', () => p.creer('reponses'))}
      <h3>Dessin et sélection</h3>
      {OUTILS_MAIN.map(([id, nom, icone]) => (
        <span key={id} className="outil-ligne">
          {outil(
            <>
              <Icone nom={icone} /> {nom}
            </>,
            () => p.prendre(id),
            p.outil === id,
          )}
        </span>
      ))}
      {outil(
        <>
          <Icone nom="texte" /> Zone de texte
        </>,
        () => p.creer('texte'),
      )}
      <h3>Aides de travail</h3>
      {p.calculatrice && outil('Calculatrice', p.calculatrice)}
      {p.plan && outil('Plan comptable', p.plan)}
      <h3>Feuilles</h3>
      {outil('Ajouter une feuille', p.nouvellePage)}
      {outil('Imprimer ou enregistrer en PDF', p.imprimer)}
      {outil('Raccourcis clavier', p.raccourcis)}
    </Panneau>
  );
}

export function BarreRapide({ outils, actif, choisir }: { outils: OutilRapide[]; actif?: string; choisir: (outil: OutilRapide) => void }) {
  if (outils.length === 0) return null;
  return (
    <div className="bureau-rapide" role="toolbar" aria-label="Outils rapides" aria-orientation="vertical">
      {outils.map((o) => (
        <button key={o} className="bouton-icone" aria-label={`${RAPIDES[o][0]} (outil rapide)`} title={RAPIDES[o][0]} aria-pressed={actif === o} onClick={() => choisir(o)}>
          <Icone nom={RAPIDES[o][1]} />
        </button>
      ))}
    </div>
  );
}

const NOMS_COULEURS: Record<Couleur, string> = { encre: 'Noir', bleu: 'Bleu', bordeaux: 'Bordeaux', jaune: 'Jaune' };
/** Épaisseur et couleur, pour l'outil en main comme pour un dessin sélectionné. */
export function ReglagesCrayon({ crayon, surligneur, changer }: { crayon: Crayon; surligneur: boolean; changer: (crayon: Crayon) => void }) {
  return (
    <>
      <span className="reglage" role="group" aria-label="Épaisseur">
        {EPAISSEURS[surligneur ? 'surligneur' : 'trait'].map(([valeur, nom]) => (
          <button key={valeur} aria-pressed={crayon.epaisseur === valeur} onClick={() => changer({ ...crayon, epaisseur: valeur })}>
            {nom}
          </button>
        ))}
      </span>
      {!surligneur && (
        <span className="reglage" role="group" aria-label="Couleur">
          {(['encre', 'bleu', 'bordeaux'] as const).map((c) => (
            <button key={c} aria-pressed={crayon.couleur === c} onClick={() => changer({ ...crayon, couleur: c })}>
              <span className="pastille-couleur" style={{ background: COULEURS[c] }} /> {NOMS_COULEURS[c]}
            </button>
          ))}
        </span>
      )}
    </>
  );
}

export interface PropsDocuments {
  fermer: () => void;
  annexes: Annexe[];
  importes: DocumentImporte[];
  syllabus?: { document: DocumentImporte; page: number };
  ouvrir: (cle: string, page?: number) => void;
  ouvertes: Set<string>;
  examen: boolean;
}
export function PanneauDocuments({ fermer, annexes, importes, syllabus, ouvrir, ouvertes, examen }: PropsDocuments) {
  const entree = (cle: string, titre: string, detail: string, page?: number) => (
    <button
      key={`${cle}${page}`}
      className="outil"
      onClick={() => {
        ouvrir(cle, page);
        if (window.innerWidth < 1600) fermer();
      }}
    >
      {titre}
      <small>{ouvertes.has(cle) && !page ? 'Ouvert sur le bureau' : detail}</small>
    </button>
  );
  return (
    <Panneau titre="Documents" fermer={fermer}>
      {annexes.length > 0 && <h3>Annexes de l'énoncé</h3>}
      {annexes.map((a) => entree(cleAnnexe(a.id), a.titre, a.pages.length > 1 ? `${a.pages.length} pages` : '1 page'))}
      {!examen && (
        <>
          <h3>Mes documents</h3>
          {syllabus && entree(clePdf(syllabus.document.id), "La page de l'exercice dans mon syllabus", `Page ${syllabus.page}`, syllabus.page)}
          {importes.map((d) => entree(clePdf(d.id), d.nom, `${d.nbPages} ${d.nbPages > 1 ? 'pages' : 'page'}`))}
          {importes.length === 0 && <p className="outil-note">Tes PDF importés dans Mes cours s'ouvriront ici.</p>}
        </>
      )}
      <p className="outil-note">Fermer un document ne le supprime jamais : il garde sa place, sa page et son zoom.</p>
    </Panneau>
  );
}

export function ListeRaccourcis({ lettres }: { lettres: boolean }) {
  const touches = (liste: [string, string][]) => (
    <dl className="raccourcis">
      {liste.map(([t, nom]) => (
        <div key={t}>
          <dt>
            <kbd>{t}</kbd>
          </dt>
          <dd>{nom}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <>
      {touches(raccourcisGeneraux(estMac()))}
      <h3>Une seule lettre</h3>
      {lettres ? (
        <>
          <p className="discret">Seulement quand tu n'écris pas dans une case.</p>
          {touches(Object.entries(LETTRES).map(([t, [, nom]]) => [t.toUpperCase(), nom]))}
        </>
      ) : (
        <p className="discret">Ces raccourcis sont désactivés dans tes paramètres.</p>
      )}
    </>
  );
}
