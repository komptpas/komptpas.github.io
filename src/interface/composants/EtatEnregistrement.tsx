import { useSyncExternalStore } from 'react';
import { useProfil } from '../../coordination/session';
import { Icone } from './Icone';

export function EtatEnregistrement() {
  const { enregistreur } = useProfil();
  const etat = useSyncExternalStore(enregistreur.abonner, () => enregistreur.etat);
  return (
    <div className={`enregistrement ${etat}`} role="status">
      {etat === 'enregistre' && (
        <>
          <Icone nom="valide" /> Enregistré
        </>
      )}
      {etat === 'enCours' && 'Enregistrement…'}
      {etat === 'probleme' && (
        <>
          <Icone nom="attention" /> Problème de sauvegarde
          <button className="bouton-lien" onClick={() => void enregistreur.vider()}>
            Réessayer
          </button>
        </>
      )}
    </div>
  );
}
