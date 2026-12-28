import { Link } from 'react-router';

export function Aide() {
  return (
    <>
      <div className="entete-page">
        <h1>Comprendre tes données et tes sauvegardes</h1>
        <p>L'essentiel : tes données sont sur cet ordinateur seulement. Exporte une copie de temps en temps.</p>
      </div>
      <div className="sections">
        <section>
          <h2>Où sont mes données ?</h2>
          <p>
            Tout est enregistré dans ton navigateur, sur cet ordinateur. Le site ne les envoie nulle part et n'en garde aucune
            copie en ligne.
          </p>
          <p>Elles restent là quand tu fermes le navigateur ou que tu éteins l'ordinateur. Elles peuvent disparaître si :</p>
          <ul>
            <li>tu effaces les données de navigation ou désinstalles le navigateur ;</li>
            <li>tu utilises une fenêtre de navigation privée ;</li>
            <li>l'ordinateur tombe en panne ;</li>
            <li>tu utilises Safari et tu passes 7 jours sans cliquer ni écrire sur le site.</li>
          </ul>
        </section>
        <section>
          <h2>Quel navigateur choisir ?</h2>
          <p>
            Sur Windows comme sur Mac, utilise de préférence Chrome, Edge ou Firefox. Le site fonctionne aussi dans Safari, mais
            Safari peut effacer ton travail après 7 jours sans l'utiliser. L'iPhone et l'iPad peuvent être concernés avec tous les
            navigateurs.
          </p>
          <p>
            Tu passes de Windows à Mac, ou l'inverse ? Une sauvegarde faite sur l'un se restaure sur l'autre. Dans Safari sur Mac, si
            la touche Tab saute des boutons, utilise Option + Tab.
          </p>
        </section>
        <section>
          <h2>Pourquoi ne les vois-je pas sur un autre ordinateur ?</h2>
          <p>
            Chaque navigateur a son propre espace de stockage. Un autre ordinateur, un autre navigateur ou une autre adresse du
            site commence donc vide. Pour y retrouver ton travail, transporte un fichier de sauvegarde.
          </p>
        </section>
        <section>
          <h2>Faire une sauvegarde</h2>
          <ol>
            <li>
              Ouvre <Link to="/parametres">Paramètres et données</Link>, puis choisis « Créer une sauvegarde ».
            </li>
            <li>Décide si tu veux la protéger par un mot de passe.</li>
            <li>Retrouve le fichier dans tes téléchargements et copie-le sur une clé USB ou un disque externe.</li>
          </ol>
          <p>
            Une copie gardée sur le même ordinateur ne te protège pas s'il tombe en panne ou s'il est volé.
          </p>
        </section>
        <section>
          <h2>Avec ou sans mot de passe ?</h2>
          <p>
            Avec un mot de passe, le fichier est chiffré : sans lui, son contenu est illisible. Sans mot de passe, toute personne
            qui a le fichier peut lire tes travaux et tes documents.
          </p>
          <p>
            Le mot de passe n'est enregistré nulle part. Si tu l'oublies, personne ne pourra ouvrir la sauvegarde, pas même
            KOMPT'PAS. Garde-le dans un endroit sûr, séparé du fichier.
          </p>
        </section>
        <section>
          <h2>Restaurer mes données</h2>
          <ol>
            <li>Ouvre KOMPT'PAS sur l'ordinateur de ton choix.</li>
            <li>
              Au premier lancement, choisis « J'ai déjà une sauvegarde ». Sinon, passe par{' '}
              <Link to="/parametres">Paramètres et données</Link>.
            </li>
            <li>Sélectionne le fichier et saisis le mot de passe s'il y en a un.</li>
            <li>Vérifie le résumé, puis confirme.</li>
          </ol>
          <p>
            Par défaut, la restauration crée un nouveau profil et ne touche pas aux autres. En cas d'erreur, tes données actuelles
            restent intactes.
          </p>
        </section>
        <section>
          <h2>Mes PDF et mes fichiers de cours</h2>
          <p>
            Tu les importes depuis <Link to="/cours/documents">Mes documents</Link>. Ils restent dans ton profil et entrent dans tes
            sauvegardes, qui deviennent donc plus volumineuses. Le site public ne contient aucun document de cours : ne partage tes
            sauvegardes et tes fichiers de cours qu'avec l'accord de leurs auteurs.
          </p>
        </section>
        <section>
          <h2>Mes exercices sont-ils enregistrés ?</h2>
          <p>
            Oui, pendant que tu travailles. Tu peux quitter le bureau et reprendre au même endroit. Tes anciens essais restent dans
            l'<Link to="/exercices?vue=historique">historique</Link>, même si tu refais l'exercice.
          </p>
          <p>
            En examen avec durée, le temps continue si tu fermes la page. À la fin, ton travail est remis automatiquement.
          </p>
        </section>
        <section>
          <h2>Qu'est-ce qui est corrigé ?</h2>
          <p>
            Les comptes en T, les fiches de comptes, les journaux, les bilans et les tableaux de réponses. Les dessins, les zones
            de texte et les éléments marqués « Brouillon » ne sont pas corrigés.
          </p>
          <p>Si un même compte existe en T et en fiche, seul le plus complet des deux est corrigé.</p>
        </section>
        <section>
          <h2>Travailler librement ou passer un examen</h2>
          <p>
            Dans <Link to="/notes">Notes et brouillons</Link>, « Nouvelles feuilles libres » ouvre le bureau sans énoncé. Ces feuilles
            sont enregistrées, mais jamais corrigées.
          </p>
          <p>
            La page <Link to="/examens">Examens</Link> propose des examens déjà préparés et vérifiés. Les outils permis et le barème
            sont indiqués avant de commencer.
          </p>
          <p>
            Sur le bureau, la touche « ? » affiche les raccourcis clavier. Tu choisis le papier, la présentation et les outils rapides
            dans <Link to="/parametres">Paramètres et données</Link>.
          </p>
        </section>
        <section>
          <h2>Les profils sont-ils privés ?</h2>
          <p>
            Ils séparent le travail de chacun, mais ne sont pas protégés par un mot de passe. Une personne qui utilise ta session
            sur l'ordinateur et ton navigateur peut les ouvrir. Pour une vraie séparation, chaque personne doit avoir sa propre session
            Windows ou macOS.
          </p>
        </section>
      </div>
    </>
  );
}
