import { useCallback, useEffect, useState, type DependencyList } from 'react';

type Etat<T> = { statut: 'chargement' } | { statut: 'pret'; valeur: T } | { statut: 'erreur' };

/** Charge des données et les recharge quand une dépendance change ou sur demande. */
export function useDonnees<T>(charger: () => Promise<T>, dependances: DependencyList) {
  const [etat, setEtat] = useState<Etat<T>>({ statut: 'chargement' });
  const [tour, setTour] = useState(0);
  useEffect(() => {
    let annule = false;
    charger().then(
      (valeur) => !annule && setEtat({ statut: 'pret', valeur }),
      () => !annule && setEtat({ statut: 'erreur' }),
    );
    return () => {
      annule = true;
    };
  }, [...dependances, tour]);
  const recharger = useCallback(() => setTour((t) => t + 1), []);
  return { etat, valeur: etat.statut === 'pret' ? etat.valeur : undefined, recharger };
}
