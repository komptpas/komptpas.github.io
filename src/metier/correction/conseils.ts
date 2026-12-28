/** Règles, indices et méthodes associés à chaque type d'erreur. L'indice oriente sans donner la réponse. */
import type { NatureErreur, Partie } from './types';

interface Conseil {
  regle: string;
  indice: string;
  methode: string;
}

const DEBIT_CREDIT = "Un compte d'actif ou de charge augmente au débit et diminue au crédit. Un compte de passif ou de produit augmente au crédit et diminue au débit.";

const GENERAUX: Record<NatureErreur, Conseil> = {
  compte: {
    regle: "Chaque opération s'inscrit dans le compte qui décrit exactement ce qui bouge : un bien, une créance, une dette, une charge ou un produit.",
    indice: "Relis l'opération : le compte choisi correspond-il bien à ce qui bouge ?",
    methode: "Demande-toi ce que l'entreprise reçoit et ce qu'elle donne ou doit. Cherche ensuite la classe du compte (1 à 5 pour le bilan, 6 pour les charges, 7 pour les produits), puis le compte dans cette classe.",
  },
  sens: {
    regle: DEBIT_CREDIT,
    indice: 'Le compte et le montant ne sont pas en cause. Regarde de quel côté tu les as inscrits.',
    methode: "Pose-toi deux questions pour chaque compte : est-ce un compte d'actif, de passif, de charge ou de produit ? Augmente-t-il ou diminue-t-il ?",
  },
  montant: {
    regle: "Le montant inscrit est celui de l'énoncé ou de la pièce justificative.",
    indice: "Compare ce montant avec celui de l'énoncé, chiffre par chiffre.",
    methode: "Reprends la phrase de l'énoncé, souligne le montant, puis recopie-le. Coche-le quand il est inscrit des deux côtés.",
  },
  calcul: {
    regle: 'Un total ou une différence se contrôle toujours une deuxième fois.',
    indice: 'La démarche semble bonne, mais le résultat du calcul est à revoir.',
    methode: 'Refais le calcul en additionnant dans un autre ordre, puis compare les deux résultats.',
  },
  interpretation: {
    regle: "Le bilan ne reprend que le patrimoine de l'entreprise.",
    indice: "Un élément de ton travail n'a peut-être pas sa place ici. Relis ce que l'énoncé en dit.",
    methode: "Pour chaque élément, demande-toi à qui il appartient et s'il fait partie de ce qui est demandé.",
  },
  oubli: {
    regle: "Chaque information de l'énoncé doit être traitée une fois.",
    indice: "Il manque quelque chose. Coche dans l'énoncé ce que tu as déjà utilisé.",
    methode: "Reprends l'énoncé ligne par ligne et coche chaque élément au moment où tu l'inscris.",
  },
  classement: {
    regle: "À l'actif, c'est l'usage du bien qui décide : durable, il est immobilisé ; sinon, il est circulant. Au passif, on sépare les propriétaires des tiers, puis les dettes selon leur échéance.",
    indice: "L'élément est bien repris, mais sa place est à vérifier.",
    methode: "Actif ou passif : l'entreprise possède-t-elle cet élément, ou le doit-elle ? Puis : durable ou non, propriétaires ou tiers, plus ou moins d'un an ?",
  },
  report: {
    regle: 'Un montant reporté reste identique : même compte, même côté, même montant.',
    indice: 'Compare ce que tu as écrit ici avec ce que tu avais écrit à l’étape précédente.',
    methode: "Reprends l'étape précédente ligne par ligne et coche chaque montant une fois reporté.",
  },
  raisonnement: {
    regle: "Une opération se décompose toujours en ce qui entre et ce qui sort, pour le même total.",
    indice: "Plusieurs points de cette opération sont à revoir. Repars de l'énoncé.",
    methode: "Décris l'opération avec tes mots : qui donne quoi, à qui, et est-ce déjà payé ? Traduis ensuite chaque partie en un compte et un côté.",
  },
  presentation: {
    regle: 'La présentation demandée par l’énoncé permet au lecteur de retrouver chaque information.',
    indice: 'Relis la consigne de présentation.',
    methode: 'Compare ta feuille avec la liste du travail demandé.',
  },
};

const PARTICULIERS: Partial<Record<`${Partie}.${NatureErreur}`, Partial<Conseil>>> = {
  'comptes.calcul': {
    regle: 'Le solde est la différence entre le total du débit et le total du crédit. Il est débiteur si le débit est le plus grand, créditeur sinon.',
    methode: 'Additionne le débit, additionne le crédit, puis soustrais le plus petit total du plus grand.',
  },
  'comptes.sens': {
    methode: "Pour l'ouverture, un poste d'actif commence au débit et un poste de passif au crédit. Pour une opération, demande-toi si le compte augmente ou diminue.",
  },
  'comptes.oubli': { indice: "Il manque une inscription au grand livre. Vérifie que chaque opération a touché au moins deux comptes." },
  'journal.oubli': {
    regle: 'Toute écriture comporte au moins un débit et un crédit, pour le même total.',
    indice: "Une opération de l'énoncé n'est pas entièrement traitée au journal.",
  },
  'bilan.calcul': { regle: "Le total de l'actif est toujours égal au total du passif. Capital = total de l'actif − total des dettes." },
};

export const conseil = (partie: Partie, nature: NatureErreur): Conseil => ({ ...GENERAUX[nature], ...PARTICULIERS[`${partie}.${nature}`] });
