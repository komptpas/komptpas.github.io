import type { Operation } from '../donnees/depot';

export type EtatEnregistrement = 'enregistre' | 'enCours' | 'probleme';

/**
 * Enregistrement automatique : regroupe les modifications proches, les écrit dans l'ordre et
 * n'annonce « enregistre » qu'après confirmation du stockage.
 * En cas d'échec, les modifications restent en mémoire et l'écriture est retentée.
 */
export class Enregistreur {
  private attente = new Map<string, Operation>();
  private minuterie: ReturnType<typeof setTimeout> | undefined;
  private enVol: Promise<boolean> | null = null;
  private abonnes = new Set<() => void>();
  private _etat: EtatEnregistrement = 'enregistre';

  constructor(
    private ecrire: (operations: Operation[]) => Promise<void>,
    private delai = 400,
    private delaiReprise = 3000,
  ) {}

  get etat() {
    return this._etat;
  }

  get aDesModificationsEnAttente() {
    return this.attente.size > 0 || this.enVol !== null;
  }

  abonner = (rappel: () => void) => {
    this.abonnes.add(rappel);
    return () => {
      this.abonnes.delete(rappel);
    };
  };

  programmer(...operations: Operation[]) {
    for (const operation of operations) this.attente.set(cle(operation), operation);
    if (this._etat !== 'probleme') this.changerEtat('enCours');
    this.planifier(this.delai);
  }

  /** Écrit tout ce qui est en attente. Renvoie `false` si une écriture a échoué. */
  vider = async (): Promise<boolean> => {
    clearTimeout(this.minuterie);
    if (this.enVol) {
      const reussi = await this.enVol;
      if (!reussi) return false;
    }
    if (this.attente.size === 0) return true;
    // Un autre appel a pu démarrer une écriture pendant l'attente.
    if (this.enVol) return this.vider();
    this.enVol = this.ecrireLot();
    const reussi = await this.enVol;
    return reussi && this.attente.size > 0 ? this.vider() : reussi;
  };

  /** Abandonne les modifications en attente (profil supprimé volontairement). */
  abandonner() {
    clearTimeout(this.minuterie);
    this.attente.clear();
    this.changerEtat('enregistre');
  }

  private async ecrireLot(): Promise<boolean> {
    const lot = this.attente;
    this.attente = new Map();
    try {
      await this.ecrire([...lot.values()]);
      this.enVol = null;
      this.changerEtat(this.attente.size > 0 ? 'enCours' : 'enregistre');
      return true;
    } catch {
      // Une modification plus récente du même élément l'emporte sur celle qui a échoué.
      this.attente = new Map([...lot, ...this.attente]);
      this.enVol = null;
      this.changerEtat('probleme');
      this.planifier(this.delaiReprise);
      return false;
    }
  }

  private planifier(delai: number) {
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => void this.vider(), delai);
  }

  private changerEtat(etat: EtatEnregistrement) {
    if (etat === this._etat) return;
    this._etat = etat;
    for (const rappel of this.abonnes) rappel();
  }
}

function cle(operation: Operation) {
  return `${operation.magasin}/${operation.type === 'mettre' ? operation.valeur.id : operation.id}`;
}
