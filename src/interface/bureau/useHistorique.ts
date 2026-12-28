import { useCallback, useReducer, useRef } from 'react';

const LIMITE = 200;
const DELAI_REGROUPEMENT = 1200;

/** Annuler et rétablir. Les frappes rapprochées dans une même case comptent pour une seule action. */
export function useHistorique<T>(initial: T, surChangement: (valeur: T) => void) {
  const etat = useRef({ passe: [] as T[], present: initial, futur: [] as T[] });
  const derniere = useRef({ cle: '', le: 0 });
  const [, rafraichir] = useReducer((n: number) => n + 1, 0);
  const rappel = useRef(surChangement);
  rappel.current = surChangement;

  const appliquer = useCallback((suivant: typeof etat.current) => {
    if (suivant.present === etat.current.present) return;
    etat.current = suivant;
    rappel.current(suivant.present);
    rafraichir();
  }, []);

  const changer = useCallback(
    (action: (valeur: T) => T, cle = '') => {
      const { passe, present } = etat.current;
      const suivant = action(present);
      if (suivant === present) return;
      const maintenant = Date.now();
      const suite = cle !== '' && cle === derniere.current.cle && maintenant - derniere.current.le < DELAI_REGROUPEMENT && passe.length > 0;
      derniere.current = { cle, le: maintenant };
      appliquer({ passe: suite ? passe : [...passe, present].slice(-LIMITE), present: suivant, futur: [] });
    },
    [appliquer],
  );
  /** Ajustement automatique de mise en page : il s'annule avec l'action qui l'a provoqué. */
  const ajuster = useCallback((action: (valeur: T) => T) => appliquer({ ...etat.current, present: action(etat.current.present) }), [appliquer]);
  const annuler = useCallback(() => {
    const { passe, present, futur } = etat.current;
    if (passe.length === 0) return;
    derniere.current.cle = '';
    appliquer({ passe: passe.slice(0, -1), present: passe.at(-1)!, futur: [present, ...futur] });
  }, [appliquer]);
  const retablir = useCallback(() => {
    const { passe, present, futur } = etat.current;
    if (futur.length === 0) return;
    derniere.current.cle = '';
    appliquer({ passe: [...passe, present], present: futur[0]!, futur: futur.slice(1) });
  }, [appliquer]);

  const { passe, present, futur } = etat.current;
  return { valeur: present, lire: () => etat.current.present, changer, ajuster, annuler, retablir, annulable: passe.length > 0, retablissable: futur.length > 0 };
}
