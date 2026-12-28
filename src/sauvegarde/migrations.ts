import type { MagasinProfil } from '../donnees/base';
import { VERSION_DONNEES } from './format';

export type Valeur = { id: string } & Record<string, unknown>;
export type Migration = (magasin: MagasinProfil, valeur: Valeur) => Valeur;

/**
 * `MIGRATIONS[n]` transforme un enregistrement de la version n vers la version n + 1.
 * Aucune n'est nécessaire tant que VERSION_DONNEES vaut 1. Une migration publiée ne doit plus changer.
 */
export const MIGRATIONS: Record<number, Migration> = {};

export function migrer(
  magasin: MagasinProfil,
  valeur: Valeur,
  depuis: number,
  vers = VERSION_DONNEES,
  migrations = MIGRATIONS,
): Valeur {
  let actuelle = valeur;
  for (let version = depuis; version < vers; version++) {
    const migration = migrations[version];
    if (!migration) throw new Error(`Migration ${version} manquante`);
    actuelle = migration(magasin, actuelle);
  }
  return actuelle;
}
