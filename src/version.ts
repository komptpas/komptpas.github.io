declare const __VERSION_APPLICATION__: string;

/** Version du site, lue dans package.json au moment de la construction. */
export const VERSION_APPLICATION = __VERSION_APPLICATION__;

/** Compare deux versions « x.y.z » : négatif si a < b, positif si a > b. */
export function comparerVersions(a: string, b: string) {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number)) as [number[], number[]];
  for (let i = 0; i < 3; i++) {
    const ecart = (x[i] ?? 0) - (y[i] ?? 0);
    if (ecart !== 0) return ecart;
  }
  return 0;
}

export function versionValide(version: unknown): version is string {
  return typeof version === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version);
}
