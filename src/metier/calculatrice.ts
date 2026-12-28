/** Calculatrice classique. Elle ne connaît ni l'exercice, ni les comptes : elle fait uniquement les calculs demandés. */

export const TAUX_TVA = [21, 12, 6] as const;
export type CalculTva = 'ajouter' | 'retirer' | 'seule';

type Jeton = number | string;

function decouper(expression: string): Jeton[] | null {
  const texte = expression
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/[−–]/g, '-')
    .replace(/[x*]/gi, '×')
    .replace(/[/:]/g, '÷');
  const jetons: Jeton[] = [];
  let i = 0;
  while (i < texte.length) {
    const nombre = /^(\d+(?:[.,]\d*)?|[.,]\d+)/.exec(texte.slice(i))?.[0];
    if (nombre) {
      jetons.push(Number(nombre.replace(',', '.')));
      i += nombre.length;
    } else if ('+-×÷()%√²'.includes(texte[i]!)) jetons.push(texte[i++]!);
    else return null;
  }
  return jetons;
}

/** Résultat du calcul ; `null` si l'expression est incomplète ou impossible (division par zéro). */
export function evaluer(expression: string): number | null {
  const jetons = decouper(expression);
  if (!jetons || jetons.length === 0) return null;
  let i = 0;
  const erreur = () => new Error('calcul');
  const facteur = (): { valeur: number; pourcent: boolean } => {
    const jeton = jetons[i++];
    let valeur: number;
    if (jeton === '-') return { ...facteurSigne(-1) };
    if (jeton === '+') return { ...facteurSigne(1) };
    if (jeton === '√') {
      valeur = Math.sqrt(facteur().valeur);
    } else if (jeton === '(') {
      valeur = somme();
      if (jetons[i++] !== ')') throw erreur();
    } else if (typeof jeton === 'number') valeur = jeton;
    else throw erreur();
    let pourcent = false;
    while (jetons[i] === '²' || jetons[i] === '%') {
      if (jetons[i++] === '²') valeur *= valeur;
      else {
        valeur /= 100;
        pourcent = true;
      }
    }
    return { valeur, pourcent };
  };
  const facteurSigne = (signe: number) => {
    const suite = facteur();
    return { valeur: signe * suite.valeur, pourcent: suite.pourcent };
  };
  const produit = () => {
    const premier = facteur();
    let { valeur, pourcent } = premier;
    while (jetons[i] === '×' || jetons[i] === '÷') {
      const operateur = jetons[i++];
      const suivant = facteur().valeur;
      if (operateur === '÷' && suivant === 0) throw erreur();
      valeur = operateur === '×' ? valeur * suivant : valeur / suivant;
      pourcent = false;
    }
    return { valeur, pourcent };
  };
  const somme = (): number => {
    let total = produit().valeur;
    while (jetons[i] === '+' || jetons[i] === '-') {
      const signe = jetons[i++] === '+' ? 1 : -1;
      const { valeur, pourcent } = produit();
      // Comme sur une calculatrice de bureau : 200 + 10 % = 220.
      total += signe * (pourcent ? total * valeur : valeur);
    }
    return total;
  };
  try {
    const total = somme();
    return i === jetons.length && Number.isFinite(total) ? arrondir(total) : null;
  } catch {
    return null;
  }
}

/** Efface les poussières du calcul binaire : 0,1 + 0,2 donne 0,3. */
const arrondir = (valeur: number) => {
  const net = Number(valeur.toPrecision(12));
  return Object.is(net, -0) ? 0 : net;
};
const auCentime = (valeur: number) => Math.round(arrondir(valeur * 100)) / 100;

export function calculerTva(montant: number, taux: number, calcul: CalculTva): number {
  if (calcul === 'ajouter') return auCentime(montant * (1 + taux / 100));
  if (calcul === 'retirer') return auCentime(montant / (1 + taux / 100));
  return auCentime((montant * taux) / 100);
}

/** Écriture belge : espace pour les milliers, virgule pour les décimales, au plus huit décimales. */
export function ecrireNombre(valeur: number): string {
  if (Math.abs(valeur) >= 1e15) return String(valeur).replace('.', ',');
  const [entier, decimales] = Number(valeur.toFixed(8)).toLocaleString('en-US', { maximumFractionDigits: 8, useGrouping: false }).replace('-', '').split('.') as [string, string?];
  return `${valeur < 0 ? '-' : ''}${entier.replace(/\B(?=(\d{3})+$)/g, ' ')}${decimales ? `,${decimales}` : ''}`;
}
