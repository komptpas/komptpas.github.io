export type CodeErreurSauvegarde = 'integrite' | 'authentification' | 'versionRecente' | 'espace' | 'ecriture';

/** Messages fixés par le cahier des charges (addendum 4), au tutoiement. */
export const MESSAGES: Record<CodeErreurSauvegarde, string> = {
  integrite: 'Le fichier de sauvegarde semble endommagé ou incomplet. Vérifie le fichier et essaie à nouveau.',
  authentification:
    'Impossible de vérifier la sauvegarde. Le mot de passe est incorrect ou le fichier a été modifié. Vérifie ton mot de passe et réessaie.',
  versionRecente:
    "Cette sauvegarde a été créée avec une version plus récente de KOMPT'PAS. Recharge le site pour vérifier si une mise à jour est disponible, puis réessaie.",
  espace:
    "Il n'y a pas assez d'espace disponible pour restaurer cette sauvegarde. Tes données actuelles n'ont pas été modifiées. Libère de l'espace, puis réessaie.",
  ecriture: "La restauration n'a pas pu être terminée. Tes données actuelles n'ont pas été modifiées. Réessaie.",
};

export class ErreurSauvegarde extends Error {
  constructor(
    readonly code: CodeErreurSauvegarde,
    options?: ErrorOptions,
  ) {
    super(MESSAGES[code], options);
    this.name = 'ErreurSauvegarde';
  }
}
