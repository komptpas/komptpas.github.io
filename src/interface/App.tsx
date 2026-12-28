import { Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router';
import { FournisseurSession, useSession } from '../coordination/session';
import { Logo } from './composants/Logo';
import { Accueil } from './pages/Accueil';
import { Bienvenue } from './pages/Bienvenue';
import { Introuvable } from './pages/Introuvable';
import {
  Aide,
  Bureau,
  BureauLibre,
  Documents,
  EditeurNote,
  Examens,
  Exercices,
  Favoris,
  Lecteur,
  MaProgression,
  MesCours,
  MesErreurs,
  Notes,
  PageChapitre,
  PageCorrection,
  PageExercice,
  PagePlanComptable,
  Parametres,
  preparerPages,
} from './pagesDifferees';
import { Attente, Secours } from './Secours';
import { Structure } from './Structure';

export function App() {
  // L'adresse est placée après « # » : l'actualisation fonctionne chez tout hébergeur statique.
  return (
    <HashRouter>
      <FournisseurSession>
        <Contenu />
      </FournisseurSession>
    </HashRouter>
  );
}

function Contenu() {
  const { phase, active } = useSession();
  const { pathname } = useLocation();
  const ouvert = active !== null && active !== undefined;
  useEffect(() => {
    if (ouvert && !import.meta.env.TEST) preparerPages();
  }, [ouvert]);
  if (phase === 'chargement') {
    return (
      <div className="plein-ecran" role="status">
        <Logo />
        <p>Ouverture de ton espace…</p>
      </div>
    );
  }
  if (phase === 'erreur') {
    return (
      <div className="plein-ecran" role="alert">
        <Logo />
        <h1>Tes données ne sont pas accessibles</h1>
        <p>
          Le navigateur refuse l'accès au stockage local. Cela arrive en navigation privée, si le stockage est désactivé ou
          si une version plus récente du site est ouverte dans un autre onglet. Aucune donnée n'a été effacée.
        </p>
        <button className="bouton principal" onClick={() => location.reload()}>
          Recharger le site
        </button>
      </div>
    );
  }
  if (!active) return <Bienvenue />;
  return (
    <Routes key={active.profil.id}>
      {/* Le bureau numérique occupe tout l’écran : il reste hors de Structure, donc sans menu latéral. */}
      <Route path="bureau/:id" element={<Seule page={pathname}><Bureau /></Seule>} />
      <Route path="bureau/libre/:id" element={<Seule page={pathname}><BureauLibre /></Seule>} />
      <Route element={<Structure />}>
        <Route index element={<Accueil />} />
        <Route path="cours" element={<MesCours />} />
        <Route path="cours/documents" element={<Documents />} />
        <Route path="cours/documents/:id" element={<Lecteur />} />
        <Route path="cours/:matiere/:chapitre" element={<PageChapitre />} />
        <Route path="exercices" element={<Exercices />} />
        <Route path="exercices/fiche/:id" element={<PageExercice />} />
        <Route path="exercices/correction/:id" element={<PageCorrection />} />
        <Route path="examens" element={<Examens />} />
        <Route path="examens/fiche/:id" element={<PageExercice />} />
        <Route path="erreurs" element={<MesErreurs />} />
        <Route path="progression" element={<MaProgression />} />
        <Route path="favoris" element={<Favoris />} />
        <Route path="plan-comptable" element={<PagePlanComptable />} />
        <Route path="notes" element={<Notes />} />
        <Route path="notes/:id" element={<EditeurNote />} />
        <Route path="parametres" element={<Parametres />} />
        <Route path="aide" element={<Aide />} />
        <Route path="*" element={<Introuvable />} />
      </Route>
    </Routes>
  );
}

/** Page qui occupe tout l'écran, sans Structure. */
const Seule = ({ page, children }: { page: string; children: ReactNode }) => (
  <Secours page={page}>
    <Suspense fallback={<Attente />}>{children}</Suspense>
  </Secours>
);
