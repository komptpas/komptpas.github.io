import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useProfil, useSession } from '../coordination/session';
import { useDonnees } from '../coordination/useDonnees';
import { lister } from '../donnees/depot';
import type { ErreurEtudiant } from '../donnees/modeles';
import { EtatEnregistrement } from './composants/EtatEnregistrement';
import { Icone } from './composants/Icone';
import { Logo } from './composants/Logo';
import { MENU } from './navigation';
import { Attente, Secours } from './Secours';

/** Cadre des pages classiques : menu latéral, barre supérieure et contenu. */
export function Structure() {
  const { profil, preferences } = useProfil();
  const { modifierPreferences } = useSession();
  const { pathname } = useLocation();
  const [tiroirOuvert, setTiroirOuvert] = useState(false);
  const contenu = useRef<HTMLElement>(null);
  const premierAffichage = useRef(true);
  const titre = titreDe(pathname);

  useEffect(() => {
    document.title = `${titre} · KOMPT'PAS`;
    setTiroirOuvert(false);
    if (premierAffichage.current) {
      premierAffichage.current = false;
      return;
    }
    // Les lecteurs d'écran et le clavier repartent du début de la nouvelle page.
    contenu.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname, titre]);

  const reduit = preferences.menuReduit;
  return (
    <div className={`structure${reduit ? ' menu-reduit' : ''}`}>
      <a
        className="lien-evitement"
        href="#contenu"
        onClick={(evenement) => {
          evenement.preventDefault();
          contenu.current?.focus();
        }}
      >
        Aller au contenu
      </a>
      <aside className="menu">
        <Menu reduit={reduit} />
        <button
          className="menu-reduire"
          aria-pressed={reduit}
          title={reduit ? 'Agrandir le menu' : undefined}
          onClick={() => modifierPreferences({ menuReduit: !reduit })}
        >
          <Icone nom={reduit ? 'agrandir' : 'reduire'} />
          <span className="libelle">Réduire le menu</span>
        </button>
      </aside>
      <Tiroir ouvert={tiroirOuvert} fermer={() => setTiroirOuvert(false)} />

      <div className="page">
        <header className="barre">
          <button className="bouton-icone ouvrir-menu" aria-label="Ouvrir le menu" onClick={() => setTiroirOuvert(true)}>
            <Icone nom="menu" />
          </button>
          <p className="barre-titre">{titre}</p>
          <EtatEnregistrement />
          <Link className="barre-lien" to="/aide">
            Aide
          </Link>
          <Link className="barre-profil" to="/parametres" aria-label={`Profil ${profil.nom}, paramètres`}>
            <span className="pastille" aria-hidden="true">
              {initiales(profil.nom)}
            </span>
            <span className="barre-nom">{profil.nom}</span>
          </Link>
        </header>
        <main id="contenu" ref={contenu} tabIndex={-1}>
          <Secours page={pathname}>
            <Suspense fallback={<Attente />}>
              <Outlet />
            </Suspense>
          </Secours>
        </main>
      </div>
    </div>
  );
}

function Menu({ reduit = false, surChoix }: { reduit?: boolean; surChoix?: () => void }) {
  const { profil } = useProfil();
  const { pathname } = useLocation();
  const { valeur: erreurs = 0 } = useDonnees(
    async () => (await lister<ErreurEtudiant>('erreurs', profil.id)).filter((e) => e.etat === 'aCorriger').length,
    [profil.id, pathname],
  );
  return (
    <>
      <Link to="/" className="menu-logo" aria-label="KOMPT'PAS, accueil" onClick={surChoix}>
        <Logo />
      </Link>
      <nav aria-label="Navigation principale">
        <ul>
          {MENU.map(({ chemin, titre, icone }) => (
            <li key={chemin} className={chemin === '/parametres' ? 'menu-separe' : undefined}>
              <NavLink to={chemin} end={chemin === '/'} title={reduit ? titre : undefined} onClick={surChoix}>
                <Icone nom={icone} />
                <span className="libelle">{titre}</span>
                {chemin === '/erreurs' && erreurs > 0 && (
                  <span className="compteur" aria-label={`${erreurs} à corriger`}>
                    {erreurs}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** Menu coulissant des tablettes et téléphones. */
function Tiroir({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogue = ref.current;
    if (!dialogue) return;
    if (ouvert && !dialogue.open) dialogue.showModal();
    if (!ouvert && dialogue.open) dialogue.close();
  }, [ouvert]);
  return (
    <dialog
      ref={ref}
      className="tiroir"
      aria-label="Menu"
      onClose={fermer}
      onClick={(evenement) => evenement.target === ref.current && fermer()}
    >
      {ouvert && (
        <div className="menu">
          <button className="bouton-icone tiroir-fermer" aria-label="Fermer le menu" onClick={fermer}>
            <Icone nom="fermer" />
          </button>
          <Menu surChoix={fermer} />
        </div>
      )}
    </dialog>
  );
}

function titreDe(chemin: string) {
  if (chemin === '/aide') return 'Aide';
  const racine = `/${chemin.split('/')[1] ?? ''}`;
  return MENU.find((entree) => entree.chemin === racine)?.titre ?? 'Page introuvable';
}

function initiales(nom: string) {
  return nom
    .split(' ')
    .slice(0, 2)
    .map((mot) => [...mot][0] ?? '')
    .join('')
    .toUpperCase();
}
