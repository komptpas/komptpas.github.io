import { useState } from 'react';
import { useSession } from '../../coordination/session';
import { Logo } from '../composants/Logo';
import { FormulaireNom } from '../composants/Profils';
import { Restauration } from '../composants/Restauration';

/** Premier lancement, ou navigateur sans aucun profil. */
export function Bienvenue() {
  const { creer } = useSession();
  const [restaurer, setRestaurer] = useState(false);
  return (
    <main className="plein-ecran">
      <Logo />
      <div className="entete-page">
        <h1>Bienvenue</h1>
        <p>KOMPT'PAS t'aide à comprendre la comptabilité belge et à t'exercer jusqu'à savoir résoudre un exercice seul.</p>
      </div>
      <FormulaireNom etiquette="Comment t'appelles-tu ?" action="Créer mon profil" valider={creer} />
      <p className="discret">
        Tes données restent dans ce navigateur, sur cet ordinateur. Rien n'est envoyé sur Internet. Pense à exporter
        régulièrement une sauvegarde.
      </p>
      <button className="bouton-lien" onClick={() => setRestaurer(true)}>
        J'ai déjà une sauvegarde
      </button>
      {restaurer && <Restauration fermer={() => setRestaurer(false)} />}
    </main>
  );
}
