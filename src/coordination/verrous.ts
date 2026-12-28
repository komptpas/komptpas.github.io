/**
 * Verrous partagés entre les onglets d'un même navigateur (Web Locks).
 * Sans cette fonction du navigateur, le site reste utilisable mais sans protection entre onglets.
 */

const VERROU_RESTAURATION = 'komptpas:restauration';

function gestionnaire(): LockManager | undefined {
  return globalThis.navigator?.locks;
}

export function avecVerrouRestauration<T>(action: () => Promise<T>): Promise<T> {
  const verrous = gestionnaire();
  return verrous ? (verrous.request(VERROU_RESTAURATION, action) as Promise<T>) : action();
}

/** N'exécute l'action que si aucune restauration n'est en cours dans un autre onglet. */
export async function siAucuneRestauration(action: () => Promise<unknown>): Promise<void> {
  const verrous = gestionnaire();
  if (!verrous) {
    await action();
    return;
  }
  await verrous.request(VERROU_RESTAURATION, { ifAvailable: true }, async (verrou) => {
    if (verrou) await action();
  });
}

export type EtatVerrou = 'attente' | 'obtenu' | 'refuse';

/**
 * Demande le droit exclusif de modifier un élément. S'il est déjà ouvert ailleurs, l'état passe
 * à « refuse », puis à « obtenu » dès que l'autre onglet le libère.
 */
export function demanderVerrou(nom: string, surEtat: (etat: EtatVerrou) => void) {
  const verrous = gestionnaire();
  if (!verrous) {
    surEtat('obtenu');
    return { liberer: () => {} };
  }
  const annulation = new AbortController();
  let liberer = () => annulation.abort();
  const minuterie = setTimeout(() => surEtat('refuse'), 400);
  verrous
    .request(`komptpas:${nom}`, { signal: annulation.signal }, () => {
      clearTimeout(minuterie);
      surEtat('obtenu');
      return new Promise<void>((resoudre) => {
        liberer = resoudre;
      });
    })
    .catch(() => {
      // Demande annulée : l'élément a été refermé avant d'obtenir le verrou.
    });
  return {
    liberer: () => {
      clearTimeout(minuterie);
      liberer();
    },
  };
}
