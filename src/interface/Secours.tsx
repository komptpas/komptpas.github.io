import { Component, type ReactNode } from 'react';

interface Props {
  /** Change avec la page : quitter une page en panne suffit pour repartir. */
  page: string;
  children: ReactNode;
}

/** Remplace une page qui ne peut pas s'afficher, plutôt que de laisser un écran vide. */
export class Secours extends Component<Props, { panne: boolean }> {
  override state = { panne: false };

  static getDerivedStateFromError() {
    return { panne: true };
  }

  override componentDidUpdate(avant: Props) {
    if (avant.page !== this.props.page && this.state.panne) this.setState({ panne: false });
  }

  override render() {
    if (!this.state.panne) return this.props.children;
    return (
      <div className="sections" role="alert">
        <div className="entete-page">
          <h1>Cette page ne s'affiche pas</h1>
          <p>
            Ta connexion est peut-être coupée, ou le site vient d'être mis à jour. Ce qui était indiqué « Enregistré » est
            toujours là.
          </p>
        </div>
        <div className="actions">
          <button className="bouton principal" onClick={() => location.reload()}>
            Recharger la page
          </button>
          <a className="bouton" href="#/">
            Revenir à l'accueil
          </a>
        </div>
      </div>
    );
  }
}

/** Affiché le temps de charger une page. */
export const Attente = () => (
  <p className="discret attente" role="status">
    Ouverture de la page…
  </p>
);
