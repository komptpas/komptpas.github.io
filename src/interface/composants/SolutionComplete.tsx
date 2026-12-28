import { useMemo, useState } from 'react';
import type { Source } from '../../contenu/types';
import { LARGEUR_FEUILLE, type ContenuBureau } from '../../metier/bureau/types';
import { travailDeReference } from '../../metier/correction/reference';
import type { Exercice } from '../../metier/exercices/types';
import { AnnexesRelues } from '../bureau/Documents';
import { Feuilles } from '../bureau/Feuilles';
import { Blocs } from './Blocs';

/** Feuilles en lecture seule, sans celles qui sont vides. */
export function FeuillesRelues({ exercice, contenu, zoom, nom }: { exercice: Exercice; contenu: ContenuBureau; zoom: number; nom: string }) {
  return (
    <div className="comparaison-feuilles" tabIndex={0} role="group" aria-label={nom}>
      <Feuilles feuilles={contenu.feuilles.filter((f) => contenu.elements.some((e) => e.feuilleId === f.id))} contenu={contenu} compact zoom={zoom} questions={exercice.resolution.questions} />
      {contenu.elements.length === 0 && <p>Aucun élément sur ces feuilles.</p>}
    </div>
  );
}

export function FeuillesSolution({ exercice, zoom }: { exercice: Exercice; zoom: number }) {
  const contenu = useMemo(() => travailDeReference(exercice), [exercice]);
  return (
    <>
      <FeuillesRelues exercice={exercice} contenu={contenu} zoom={zoom} nom="Solution de référence" />
      <p className="discret">
        {exercice.origine === 'cours' ? "Corrigé établi et vérifié par KOMPT'PAS, à partir de ton syllabus." : "Solution vérifiée par KOMPT'PAS."} Une autre présentation correcte est acceptée.
      </p>
    </>
  );
}

/** L'exercice en entier : son énoncé, puis toutes ses réponses. */
export function SolutionComplete({ exercice, sources }: { exercice: Exercice; sources: Map<string, Source> }) {
  // La feuille tient en largeur ; sur un téléphone, elle reste lisible et se fait glisser.
  const [zoom, setZoom] = useState(() => Math.max(0.7, Math.min(0.9, Math.floor(((window.innerWidth - 96) / LARGEUR_FEUILLE) * 20) / 20)));
  return (
    <section className="corrige" aria-label="Exercice corrigé en entier">
      <h4>Énoncé</h4>
      <Blocs blocs={exercice.enonce} sources={sources} />
      <AnnexesRelues annexes={exercice.annexes ?? []} />
      <div className="actions">
        <h4>Solution complète</h4>
        <label className="actions">
          Taille
          <input type="range" min={0.35} max={1.2} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
      </div>
      <FeuillesSolution exercice={exercice} zoom={zoom} />
    </section>
  );
}
