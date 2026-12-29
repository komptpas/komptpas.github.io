import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { appliquerOperations, lire, lister } from '../donnees/depot';
import { PREFERENCES_DEFAUT, type Preferences } from '../donnees/modeles';
import {
  creerProfil,
  lireProfilActif,
  listerProfils,
  memoriserProfilActif,
  nettoyerIncomplets,
  renommerProfil,
  supprimerProfil,
  type Profil,
} from '../donnees/profils';
import { Enregistreur } from './enregistreur';
import { reclasserReponsesVides } from './exercices';
import { memoireOnglet } from './memoireOnglet';
import { siAucuneRestauration } from './verrous';

export interface SessionProfil {
  profil: Profil;
  preferences: Preferences;
  enregistreur: Enregistreur;
}

interface Session {
  phase: 'chargement' | 'pret' | 'erreur';
  profils: Profil[];
  active: SessionProfil | null;
  /** Ouvre un profil après avoir enregistré le travail du précédent. */
  ouvrirProfil: (profil: Profil) => Promise<void>;
  creer: (nom: string) => Promise<void>;
  renommer: (id: string, nom: string) => Promise<void>;
  supprimer: (id: string) => Promise<void>;
  modifierPreferences: (changements: Partial<Preferences>) => void;
}

const Contexte = createContext<Session | null>(null);
const CLE_ONGLET = 'profil';

/** Données d'avant la version 0.5.2, y compris celles d'une ancienne sauvegarde. Un échec n'empêche pas d'ouvrir le profil. */
async function reclasser(profilId: string) {
  try {
    if (await lire('parametres', profilId, 'reponsesVides')) return;
    if ((await lister('corrections', profilId)).length === 0) return;
    await reclasserReponsesVides(profilId);
  } catch {
    // Nouvel essai à la prochaine ouverture : rien n'a été écrit.
  }
}

export class TravailNonEnregistre extends Error {
  constructor() {
    super("Ton dernier travail n'a pas pu être enregistré. Attends que l'enregistrement réussisse, puis réessaie.");
  }
}

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Session['phase']>('chargement');
  const [profils, setProfils] = useState<Profil[]>([]);
  const [active, setActive] = useState<SessionProfil | null>(null);
  const activeRef = useRef<SessionProfil | null>(null);

  const definirActive = useCallback((session: SessionProfil | null) => {
    activeRef.current = session;
    setActive(session);
  }, []);

  const charger = useCallback(
    async (profil: Profil) => {
      const enregistrees = await lire<Preferences>('parametres', profil.id, 'preferences');
      const enregistreur = new Enregistreur((operations) => appliquerOperations(profil.id, operations));
      await reclasser(profil.id);
      memoireOnglet.ecrire(CLE_ONGLET, profil.id);
      await memoriserProfilActif(profil.id);
      definirActive({ profil, preferences: { ...PREFERENCES_DEFAUT, ...enregistrees }, enregistreur });
    },
    [definirActive],
  );

  useEffect(() => {
    let annule = false;
    void (async () => {
      try {
        await siAucuneRestauration(nettoyerIncomplets);
        const liste = await listerProfils();
        // Chaque onglet garde son profil après actualisation ; sinon, on reprend le dernier utilisé.
        const id = memoireOnglet.lire(CLE_ONGLET) ?? (await lireProfilActif());
        const profil = liste.find((p) => p.id === id) ?? liste[0];
        if (annule) return;
        setProfils(liste);
        if (profil) await charger(profil);
        if (!annule) setPhase('pret');
      } catch {
        if (!annule) setPhase('erreur');
      }
    })();
    return () => {
      annule = true;
    };
  }, [charger]);

  useEffect(() => {
    const surMasquage = () => {
      if (document.visibilityState === 'hidden') void activeRef.current?.enregistreur.vider();
    };
    const surFermeture = (evenement: BeforeUnloadEvent) => {
      const enregistreur = activeRef.current?.enregistreur;
      if (!enregistreur?.aDesModificationsEnAttente) return;
      void enregistreur.vider();
      evenement.preventDefault();
    };
    document.addEventListener('visibilitychange', surMasquage);
    window.addEventListener('beforeunload', surFermeture);
    return () => {
      document.removeEventListener('visibilitychange', surMasquage);
      window.removeEventListener('beforeunload', surFermeture);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.taille = active?.preferences.tailleTexte ?? 'normale';
  }, [active?.preferences.tailleTexte]);

  const session = useMemo<Session>(() => {
    const ouvrirProfil = async (profil: Profil) => {
      const enregistreur = activeRef.current?.enregistreur;
      const liste = await listerProfils();
      const toujoursPresent = liste.some((p) => p.id === activeRef.current?.profil.id);
      // Si le profil courant vient d'être remplacé, son travail en attente n'a plus de destination.
      if (!toujoursPresent) enregistreur?.abandonner();
      else if (enregistreur && !(await enregistreur.vider())) throw new TravailNonEnregistre();
      await charger(profil);
      setProfils(liste);
    };
    return {
      phase,
      profils,
      active,
      ouvrirProfil,
      creer: async (nom) => {
        const profil = await creerProfil(nom);
        // Demande au navigateur de ne pas effacer les données de lui-même. Il peut refuser.
        void navigator.storage?.persist?.().catch(() => false);
        await ouvrirProfil(profil);
      },
      renommer: async (id, nom) => {
        const profil = await renommerProfil(id, nom);
        setProfils(await listerProfils());
        if (activeRef.current?.profil.id === id) definirActive({ ...activeRef.current, profil });
      },
      supprimer: async (id) => {
        await supprimerProfil(id);
        const liste = await listerProfils();
        if (activeRef.current?.profil.id === id) {
          activeRef.current.enregistreur.abandonner();
          if (liste[0]) await charger(liste[0]);
          else definirActive(null);
        }
        setProfils(liste);
      },
      modifierPreferences: (changements) => {
        const courante = activeRef.current;
        if (!courante) return;
        const preferences = { ...courante.preferences, ...changements };
        courante.enregistreur.programmer({ type: 'mettre', magasin: 'parametres', valeur: preferences });
        definirActive({ ...courante, preferences });
      },
    };
  }, [phase, profils, active, charger, definirActive]);

  return <Contexte value={session}>{children}</Contexte>;
}

export function useSession() {
  const session = useContext(Contexte);
  if (!session) throw new Error('FournisseurSession manquant');
  return session;
}

/** Réservé aux écrans affichés lorsqu'un profil est ouvert. */
export function useProfil(): SessionProfil {
  const { active } = useSession();
  if (!active) throw new Error('Aucun profil ouvert');
  return active;
}
