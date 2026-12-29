/** Petites briques communes à tous les modèles d'exercices. */
import type { Bloc } from '../../contenu/types';
import { euros } from '../montants';
import type { OperationComptable, Resolution } from './types';

export const texte = (t: string): Bloc => ({ type: 'texte', texte: t });
export const liste = (elements: string[], ordonnee = false): Bloc => ({ type: 'liste', elements, ordonnee });
export const VIDE: Resolution = { comptes: [], ouverture: [], operations: [], intrus: [], questions: [], travaux: [], numerosExiges: false };

export const ENTREPRISES = [
  { nom: "l'imprimerie Delvaux" },
  { nom: 'la menuiserie Renard' },
  { nom: 'le garage Mertens' },
  { nom: "l'agence Horizon" },
  { nom: 'la boulangerie Simon' },
  { nom: "l'entreprise de jardinage Vertigo" },
  { nom: 'le studio photo Claes' },
  { nom: 'la société de nettoyage Brillant' },
] as const;
export const maj = (t: string) => t[0]!.toUpperCase() + t.slice(1);
export const deEntreprise = (nom: string) => (nom.startsWith('le ') ? `du ${nom.slice(3)}` : `de ${nom}`);

export const METHODE_ECRITURE = [
  "Pour chaque opération, cherche les deux comptes qui bougent. Demande-toi ce que l'entreprise reçoit et ce qu'elle donne ou doit.",
  "Pour chacun, demande-toi s'il augmente ou diminue.",
  "Un compte d'actif ou de charge augmente au débit. Un compte de passif ou de produit augmente au crédit.",
  'Vérifie que le total du débit est égal au total du crédit pour chaque opération.',
];
export const renumeroter = (operations: OperationComptable[]) => operations.map((o, i) => ({ ...o, numero: String(i + 1) }));
/** Un mois chargé peut dépasser le 31 : on resserre alors les écarts les plus grands, sans jamais mettre deux opérations le même jour. */
export function dansLeMois(operations: OperationComptable[], dernier = 31): OperationComptable[] {
  const jours = operations.map((o) => Number(o.date.slice(0, 2)));
  while (jours.at(-1)! > dernier) {
    const ecarts = jours.map((j, i) => j - (jours[i - 1] ?? 0));
    const large = ecarts.lastIndexOf(Math.max(...ecarts));
    for (let i = large; i < jours.length; i++) jours[i]!--;
  }
  return operations.map((o, i) => ({ ...o, date: `${String(jours[i]).padStart(2, '0')}${o.date.slice(2)}` }));
}
export const blocOperations = (operations: OperationComptable[]): Bloc => liste(operations.map((o) => `**(${o.numero})** ${o.date} : ${o.enonce}`));
export { euros };
