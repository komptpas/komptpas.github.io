import { Link } from 'react-router';

export function Introuvable() {
  return (
    <div className="entete-page">
      <h1>Page introuvable</h1>
      <p>Cette adresse ne correspond à aucune page de KOMPT'PAS.</p>
      <p>
        <Link to="/">Revenir à l'accueil</Link>
      </p>
    </div>
  );
}
