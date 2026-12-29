/** Crée un exercice à la demande et le contrôle avant de le proposer. Un exercice douteux n'est jamais affiché. */
import { corriger } from '../correction/corriger';
import { travailDeReference } from '../correction/reference';
import { mouvements, postesBilan, RUBRIQUES, solde, soldes } from './comptabilite';
import { modeleDe } from './modeles';
import type { Alea, Difficulte, Exercice, Modele, Question, Resolution } from './types';

const ESSAIS = 60;

/** Tirage reproductible : une même graine redonne le même exercice. */
export function creerAlea(graine: number): Alea {
  let etat = graine >>> 0;
  const suivant = () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entier = (min: number, max: number) => min + Math.floor(suivant() * (max - min + 1));
  const utilises = new Set<number>();
  return {
    entier,
    // Deux montants identiques rendraient la correction ambiguë.
    montant(min, max, pas) {
      for (let i = 0; i < 200; i++) {
        const montant = (min + entier(0, Math.floor((max - min) / pas)) * pas) * 100;
        if (utilises.has(montant)) continue;
        utilises.add(montant);
        return montant;
      }
      throw new Error('Plus de montant disponible');
    },
    choisir: (liste) => liste[entier(0, liste.length - 1)]!,
    melanger(liste) {
      const copie = [...liste];
      for (let i = copie.length - 1; i > 0; i--) {
        const j = entier(0, i);
        [copie[i], copie[j]] = [copie[j]!, copie[i]!];
      }
      return copie;
    },
  };
}

/** Anomalies d'une résolution, recalculées sans passer par le modèle qui l'a produite. */
export function anomalies(resolution: Resolution): string[] {
  const liste: string[] = [];
  const exiger = (condition: boolean, message: string) => {
    if (!condition) liste.push(message);
  };
  const cles = resolution.comptes.map((c) => c.cle);
  exiger(new Set(cles).size === cles.length, 'compte en double');
  exiger(resolution.travaux.length + resolution.questions.length > 0, 'rien à résoudre');
  for (const m of mouvements(resolution)) exiger(Number.isSafeInteger(m.montant) && m.montant > 0, `montant invalide : ${m.cle}`);
  for (const operation of resolution.operations) {
    exiger(solde(operation.lignes) === 0, `écriture déséquilibrée : ${operation.id}`);
    exiger(operation.lignes.length >= 2, `écriture incomplète : ${operation.id}`);
  }
  exiger(new Set(resolution.operations.map((o) => o.id)).size === resolution.operations.length, 'opération en double');
  if (resolution.ouverture.length > 0) {
    const depart = { ...resolution, operations: [] };
    exiger([...soldes(depart).values()].reduce((a, b) => a + b, 0) === 0, 'situation de départ déséquilibrée');
    const total = (cote: string) => postesBilan(resolution).reduce((t, p) => (RUBRIQUES[p.rubrique].cote === cote ? t + p.montant : t), 0);
    exiger(total('actif') === total('passif'), 'bilan déséquilibré');
    // Une caisse négative ou un client qui a trop payé rendrait l'énoncé contradictoire.
    for (const poste of postesBilan(resolution)) exiger(poste.cle === 'resultat' || poste.montant > 0, `solde impossible : ${poste.cle}`);
  }
  for (const question of resolution.questions) {
    if (typeof question.attendu === 'number') exiger(Number.isSafeInteger(question.attendu) && question.attendu >= 0, `réponse invalide : ${question.id}`);
    else exiger(question.attendu.length > 0 && question.attendu.every((r) => !question.choix || question.choix.includes(r)), `réponse absente : ${question.id}`);
  }
  exiger(new Set(resolution.questions.map((q) => q.id)).size === resolution.questions.length, 'question en double');
  return liste;
}

export function verifierExercice(exercice: Exercice): string[] {
  const liste = anomalies(exercice.resolution);
  if (liste.length > 0) return liste;
  // Le corrigé de référence, recopié sur un bureau, doit être reconnu entièrement juste.
  const { erreurs } = corriger(exercice, travailDeReference(exercice));
  return erreurs.map((e) => `corrigé refusé : ${e.cle}`);
}

export function genererExercice(modele: Modele, difficulte: Difficulte, graine = nouvelleGraine()): Exercice {
  for (let essai = 0; essai < ESSAIS; essai++) {
    const reelle = (graine + essai * 7919) >>> 0;
    let exercice: Exercice;
    try {
      const { competences, ...contenu } = modele.generer(creerAlea(reelle), difficulte);
      exercice = {
        ...contenu,
        id: `${modele.id}.v${modele.version}.${difficulte}.${reelle}`,
        version: modele.version,
        famille: modele.id,
        titre: modele.titre,
        categorie: modele.categorie,
        origine: 'genere',
        niveau: modele.niveau,
        matiereId: modele.matiereId,
        chapitreIds: modele.chapitreIds,
        competences: competences ?? modele.competences,
        difficulte,
        generation: { modeles: [modele.id], graine: reelle },
      };
    } catch {
      continue;
    }
    if (verifierExercice(exercice).length === 0) return exercice;
  }
  throw new Error("Aucun exercice vérifié n'a pu être préparé. Réessaie ou choisis un autre niveau.");
}

/** Réunit plusieurs modèles en un seul exercice, partie par partie. */
export function combinerExercices(ids: string[], difficulte: Difficulte, graine = nouvelleGraine()): Exercice {
  const modeles = ids.map((id) => modeleDe(id));
  if (modeles.length < 2 || modeles.some((m) => !m)) throw new Error('Cette combinaison ne contient pas assez de compétences.');
  const parties = (modeles as Modele[]).map((modele, i) => genererExercice(modele, niveauProche(modele, difficulte), graine + i * 101));
  const structurees = parties.filter((p) => p.resolution.travaux.length > 0);
  if (structurees.length > 1) throw new Error('Ces compétences ne peuvent pas encore être réunies dans un seul exercice.');
  const socle = structurees[0]?.resolution ?? parties[0]!.resolution;
  const premiere = parties[0]!;
  const tolerance = Math.max(0, ...parties.map((p) => p.resolution.tolerance ?? 0));
  return {
    ...premiere,
    id: `combinaison.${ids.join('+')}.${difficulte}.${graine}`,
    famille: `combinaison.${[...ids].sort().join('+')}`,
    titre: `Combinaison : ${parties.map((p) => p.titre.toLowerCase()).join(', puis ')}`,
    categorie: 'combine',
    origine: 'combinaison',
    difficulte,
    chapitreIds: [...new Set(parties.flatMap((p) => p.chapitreIds))],
    competences: [...new Set(parties.flatMap((p) => p.competences))],
    annexes: parties.flatMap((p) => p.annexes ?? []),
    enonce: parties.flatMap((p, i) => [{ type: 'texte' as const, texte: `**Partie ${i + 1}. ${p.titre}**` }, ...p.enonce]),
    consigne: parties.map((p, i) => `Partie ${i + 1} : ${p.consigne}`).join(' '),
    methode: parties.flatMap((p, i) => p.methode.map((etape) => `Partie ${i + 1}. ${etape}`)),
    duree: parties.reduce((total, p) => total + p.duree, 0),
    resolution: { ...socle, questions: reunirQuestions(parties.map((p) => p.resolution.questions)), ...(tolerance ? { tolerance } : {}) },
    generation: { modeles: ids, graine },
  };
}

/** Deux parties peuvent nommer une réponse de la même façon (« net ») : la seconde est alors renommée, formules comprises. */
function reunirQuestions(parties: Question[][]): Question[] {
  const pris = new Set<string>();
  return parties.flatMap((questions, i) => {
    const renomme = new Map(questions.map((q) => [q.id, pris.has(q.id) ? `p${i + 1}-${q.id}` : q.id]));
    for (const id of renomme.values()) pris.add(id);
    return questions.map((q) => ({
      ...q,
      id: renomme.get(q.id)!,
      ...(q.formule ? { formule: q.formule.map((f) => ({ ...f, question: renomme.get(f.question) ?? f.question })) } : {}),
    }));
  });
}

export const niveauProche = (modele: Modele, difficulte: Difficulte) =>
  modele.difficultes.reduce((a, b) => (Math.abs(b - difficulte) < Math.abs(a - difficulte) ? b : a));

/** Une seule partie structurée (journal, comptes ou bilan) par combinaison, dans une même matière ; les autres sont des questions. */
export function combinaisonPossible(ids: string[]) {
  const modeles = ids.map((id) => modeleDe(id));
  return ids.length >= 2 && modeles.filter((m) => !m?.courts).length <= 1 && new Set(modeles.map((m) => m?.matiereId)).size === 1;
}

export const nouvelleGraine = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000_000;
