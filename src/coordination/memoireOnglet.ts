/** Petites informations propres à l'onglet. Leur absence ne doit jamais bloquer le site. */
export const memoireOnglet = {
  lire(cle: string): string | null {
    try {
      return sessionStorage.getItem(`komptpas:${cle}`);
    } catch {
      return null;
    }
  },
  ecrire(cle: string, valeur: string) {
    try {
      sessionStorage.setItem(`komptpas:${cle}`, valeur);
    } catch {
      // Stockage de session désactivé : sans conséquence.
    }
  },
};
