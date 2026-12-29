/**
 * Compare le travail de l'étudiant à la solution de référence, dans l'ordre de résolution :
 * réponses, journal, grand livre, bilan. Une étape cohérente avec une erreur précédente est une conséquence :
 * elle est rattachée à cette erreur et n'est pas comptée une seconde fois.
 */
import type { Bilan, CompteT, ContenuBureau, Fiche, Journal, LigneBilan, LigneJournal } from '../bureau/types';
import { CLE_RESULTAT, compteDe, mouvements, postesBilan, RUBRIQUES, solde, soldes, type PosteBilan } from '../exercices/comptabilite';
import type { CleRubrique, CompteUtilise, Exercice, OperationComptable, Resolution, Sens } from '../exercices/types';
import { ecrireMontant, euros, lireMontant, valeur } from '../montants';
import { normaliser } from '../recherche';
import { conseil } from './conseils';
import { nomsDe, reconnaitreCompte, ressemblance, rubriquesDuTitre } from './reconnaissance';
import type { Constat, Correction, NatureErreur, Partie, PointControle } from './types';

interface Inscription {
  cle?: string;
  etiquette: string;
  sens: Sens;
  montant: number;
  numero: string;
  elementId: string;
}
const COTE: Record<Sens, string> = { D: 'débit', C: 'crédit' };
const RIEN = 'Rien n’est indiqué';

export function corriger(exercice: Exercice, contenu: ContenuBureau): Correction {
  return new Correcteur(exercice, contenu).tout();
}

class Correcteur {
  private readonly r: Resolution;
  private readonly points: PointControle[] = [];
  private readonly erreurs: Constat[] = [];
  /** Constats portant sur un travail absent, et non sur un travail faux. */
  private readonly nonFaits = new Set<Constat>();
  private readonly remarques = new Set<string>();
  private readonly elements: ContenuBureau['elements'];
  /** Écriture réellement passée au journal par l'étudiant, par opération. */
  private readonly auJournal = new Map<string, Inscription[]>();
  /** Erreur à l'origine d'un écart dans un compte. */
  private readonly causes = new Map<string, Constat>();
  private readonly soldesEtudiant = new Map<string, number>();

  constructor(exercice: Exercice, contenu: ContenuBureau) {
    this.r = exercice.resolution;
    const rang = new Map(contenu.feuilles.map((f, i) => [f.id, i]));
    this.elements = contenu.elements
      .filter((e) => !e.brouillon)
      .map((e) => accepterArrondis(e, this.r))
      .sort((a, b) => (rang.get(a.feuilleId) ?? 0) - (rang.get(b.feuilleId) ?? 0) || a.y - b.y || a.x - b.x);
  }

  tout(): Correction {
    if (this.r.questions.length > 0) this.questions();
    if (this.r.travaux.includes('journal')) this.journal();
    if (this.r.travaux.includes('comptes')) this.comptes();
    if (this.r.travaux.includes('bilan')) this.bilan();
    const absents = new Set([...this.nonFaits].map((c) => c.cle));
    return {
      points: this.points.map((p) => (p.etat === 'faux' && absents.has(p.cle) ? { ...p, etat: 'absent' } : p)),
      erreurs: this.erreurs.filter((e) => !this.nonFaits.has(e)),
      nonFaits: this.erreurs.filter((e) => this.nonFaits.has(e)),
      remarques: [...this.remarques],
    };
  }

  /* ---------- Outils ---------- */

  private juste(cle: string, intitule: string, competence: string) {
    this.points.push({ cle, intitule, competence, etat: 'juste' });
  }

  private erreur(partie: Partie, nature: NatureErreur, c: Pick<Constat, 'cle' | 'element' | 'reponse' | 'attendue' | 'explication' | 'competence'> & Partial<Constat>) {
    const constat: Constat = { partie, nature, certaine: true, consequences: [], ...conseil(partie, nature), ...c };
    this.erreurs.push(constat);
    this.points.push({ cle: c.cle, intitule: c.element, competence: c.competence, etat: 'faux' });
    return constat;
  }

  /** L'étudiant n'a rien écrit à cet endroit : ce n'est pas une erreur, sauf si la suite de son travail en est faussée. */
  private pasFait(constat: Constat, absent = true) {
    if (absent) this.nonFaits.add(constat);
    return constat;
  }

  private consequence(cause: Constat, cle: string, intitule: string, competence: string, texte: string, etat: 'consequence' | 'neutre' = 'consequence') {
    if (!cause.consequences.includes(texte)) cause.consequences.push(texte);
    if (etat === 'consequence') this.nonFaits.delete(cause);
    this.points.push({ cle, intitule, competence, etat });
  }

  private nom(cle: string) {
    return cle === CLE_RESULTAT ? "Résultat de l'exercice" : compteDe(this.r, cle).intitule;
  }

  private etiquette(compte: CompteUtilise) {
    return this.r.numerosExiges && compte.numeros[0] ? `${compte.numeros[0]} ${compte.intitule}` : compte.intitule;
  }

  /* ---------- Tableau de réponses ---------- */

  private questions() {
    const tableau = this.elements.find((e) => e.type === 'reponses');
    const valeurs = tableau?.valeurs ?? {};
    const montants = new Map<string, number>();
    const fautes = new Map<string, Constat>();
    for (const question of this.r.questions) {
      const saisie = (valeurs[question.id] ?? '').trim();
      const cle = `reponse:${question.id}`;
      const commun = { cle, element: question.intitule, explication: question.explication, competence: question.competence, elementId: tableau?.id };
      if (typeof question.attendu !== 'number') {
        const attendues = question.attendu;
        const bonne = question.choix ? attendues.includes(saisie) : attendues.some((a) => normaliser(a) === normaliser(saisie) || ressemblance(saisie, [a]) >= 0.8);
        if (bonne) this.juste(cle, question.intitule, question.competence);
        else this.pasFait(this.erreur('reponses', saisie ? 'classement' : 'oubli', { ...commun, reponse: saisie || RIEN, attendue: attendues.join(' ou '), ...(question.choix ? {} : { certaine: !saisie }) }), !saisie);
        continue;
      }
      const montant = lireMontant(saisie);
      if (montant !== null && !Number.isNaN(montant)) montants.set(question.id, montant);
      if (montant === question.attendu) {
        this.juste(cle, question.intitule, question.competence);
        continue;
      }
      const parts = question.formule?.map((f) => ({ ...f, montant: montants.get(f.question) }));
      const cause = question.formule?.map((f) => fautes.get(f.question)).find(Boolean);
      const calcule = parts?.every((p) => p.montant !== undefined) ? parts.reduce((t, p) => t + p.signe * p.montant!, question.donnee ?? 0) : undefined;
      if (cause && montant !== null && calcule === montant) {
        this.consequence(cause, cle, question.intitule, question.competence, `« ${question.intitule} » : ton calcul est cohérent avec cette erreur, mais le résultat change.`);
        // Le calcul suivant peut encore reporter la même erreur.
        fautes.set(question.id, cause);
        continue;
      }
      const nature = montant === null ? 'oubli' : Number.isNaN(montant) ? 'presentation' : 'calcul';
      fautes.set(question.id, this.pasFait(this.erreur('reponses', nature, { ...commun, reponse: saisie || RIEN, attendue: euros(question.attendu) }), montant === null));
    }
  }

  /* ---------- Livre-journal ---------- */

  private lireJournaux(): Inscription[][] {
    const ecritures: Inscription[][] = [];
    for (const journal of this.elements.filter((e): e is Journal => e.type === 'journal')) {
      let courante: Inscription[] = [];
      const terminer = () => {
        if (courante.length > 0) ecritures.push(courante);
        courante = [];
      };
      const deuxCotes = () => courante.some((i) => i.sens === 'D') && courante.some((i) => i.sens === 'C');
      for (const ligne of journal.lignes) {
        const vide = !Object.values(ligne).some((v) => v?.trim());
        const nouvelle = vide || (deuxCotes() && (!!ligne.date?.trim() || !!ligne.piece?.trim() || solde(courante) === 0));
        if (nouvelle) terminer();
        for (const inscription of this.lireLigne(ligne, journal.id)) courante.push(inscription);
      }
      terminer();
    }
    return ecritures;
  }

  private lireLigne(ligne: LigneJournal, elementId: string): Inscription[] {
    const [numero, libelle] = [ligne.compte?.trim() ?? '', ligne.libelle?.trim() ?? ''];
    const compte = reconnaitreCompte(numero, libelle || numero, this.r.comptes);
    const inscriptions: Inscription[] = [];
    for (const [sens, saisie] of [['D', ligne.debit], ['C', ligne.credit]] as const) {
      const montant = lireMontant(saisie ?? '');
      if (montant === null) continue;
      if (Number.isNaN(montant)) {
        this.remarques.add(`Au journal, « ${saisie} » n'est pas un montant lisible. Il n'a pas pu être corrigé.`);
        continue;
      }
      inscriptions.push({ cle: compte?.cle, etiquette: [numero, libelle].filter(Boolean).join(' ') || 'compte non indiqué', sens, montant, numero: '', elementId });
    }
    if (inscriptions.length > 0 && compte && this.r.numerosExiges) {
      if (!numero) this.remarques.add('Au journal, indique aussi le numéro du compte à chaque ligne.');
      else if (numero.replace(/\D/g, '').length < Math.min(...compte.numeros.map((n) => n.length))) {
        this.remarques.add(`Le compte ${numero} est accepté, mais le PCMN permet d'être plus précis (${compte.numeros[0]}).`);
      }
      if (numero && libelle && ressemblance(libelle, nomsDe(compte)) === 0) {
        this.remarques.add(`Le libellé « ${libelle} » ne ressemble pas au nom du compte ${numero}. Ce n'est pas compté comme une erreur.`);
      }
    }
    return inscriptions;
  }

  private journal() {
    const ecritures = this.lireJournaux();
    // Chaque écriture de l'étudiant est rapprochée de l'opération qui lui ressemble le plus.
    const paires = this.r.operations
      .flatMap((operation, o) => ecritures.map((ecriture, e) => ({ operation, ecriture, o, e, score: proximite(operation, ecriture) })))
      .filter((p) => p.score > 0)
      .sort((a, b) => b.score - a.score || Math.abs(a.o - a.e) - Math.abs(b.o - b.e));
    const associees = new Map<string, Inscription[]>();
    const prises = new Set<Inscription[]>();
    for (const { operation, ecriture } of paires) {
      if (associees.has(operation.id) || prises.has(ecriture)) continue;
      associees.set(operation.id, ecriture);
      prises.add(ecriture);
    }
    for (const operation of this.r.operations) {
      const ecriture = associees.get(operation.id) ?? [];
      this.auJournal.set(operation.id, ecriture);
      this.comparerOperation('journal', operation, ecriture);
    }
    for (const ecriture of ecritures.filter((e) => !prises.has(e))) {
      const premiere = ecriture[0]!;
      this.erreur('journal', 'interpretation', {
        cle: `journal:en-trop:${this.points.length}`,
        element: 'Écriture sans opération correspondante',
        reponse: ecriture.map(decrire).join(' ; '),
        attendue: "Aucune écriture de ce type n'est demandée",
        explication: "Je n'ai trouvé aucune opération de l'énoncé qui correspond à cette écriture. Elle est peut-être en double.",
        competence: 'journal-passer-ecriture',
        certaine: false,
        elementId: premiere.elementId,
      });
    }
  }

  /** Compare une opération à ce qui a été inscrit, et produit au plus une erreur. */
  private comparerOperation(partie: 'journal' | 'comptes', operation: OperationComptable, inscrites: Inscription[]) {
    const cle = `${partie}:${operation.id}`;
    const element = `Opération (${operation.numero}) : ${operation.libelle}`;
    const competence = partie === 'journal' ? operation.competence : this.r.travaux.includes('journal') ? 'journal-reporter-grand-livre' : operation.competence;
    const restantes = [...inscrites];
    const retirer = (test: (i: Inscription) => boolean) => {
      const rang = restantes.findIndex(test);
      return rang < 0 ? undefined : restantes.splice(rang, 1)[0];
    };
    const manquantes = operation.lignes.filter((l) => !retirer((i) => i.cle === l.cle && i.sens === l.sens && i.montant === l.montant));
    if (manquantes.length === 0 && restantes.length === 0) {
      this.juste(cle, element, competence);
      return undefined;
    }

    const ecarts: { nature: NatureErreur; cle: string }[] = [];
    for (const ligne of manquantes) {
      const memeMontant = (i: Inscription) => i.montant === ligne.montant;
      if (retirer((i) => i.cle === ligne.cle && memeMontant(i))) ecarts.push({ nature: 'sens', cle: ligne.cle });
      else if (retirer((i) => i.cle === ligne.cle && i.sens === ligne.sens)) ecarts.push({ nature: 'montant', cle: ligne.cle });
      else if (retirer((i) => i.sens === ligne.sens && memeMontant(i))) ecarts.push({ nature: 'compte', cle: ligne.cle });
      else if (retirer(memeMontant)) ecarts.push({ nature: 'raisonnement', cle: ligne.cle });
      else ecarts.push({ nature: 'oubli', cle: ligne.cle });
    }
    const natures = new Set(ecarts.map((e) => e.nature));
    if (restantes.length > 0 && natures.size === 0) natures.add('raisonnement');
    const nature: NatureErreur = natures.size === 1 ? [...natures][0]! : 'raisonnement';
    const lignes = (liste: { cle?: string; etiquette?: string; sens: Sens; montant: number }[]) =>
      liste.map((l) => `${COTE[l.sens]} ${l.etiquette ?? this.etiquette(compteDe(this.r, l.cle!))} ${ecrireMontant(l.montant)}`).join(' ; ');
    const concernes = [...new Set(ecarts.map((e) => this.nom(e.cle)))];
    const constat = this.erreur(partie, nature, {
      cle,
      element,
      reponse: inscrites.length > 0 ? lignes(inscrites) : RIEN,
      attendue: lignes(operation.lignes),
      explication: operation.explication,
      competence,
      // Plusieurs écarts différents dans une même opération : la cause exacte reste une hypothèse.
      certaine: natures.size === 1,
      elementId: inscrites[0]?.elementId,
      ...(nature === 'sens' && ecarts.length === operation.lignes.length ? { indice: 'Les comptes et les montants sont justes. Regarde de quel côté tu as inscrit chacun.' } : {}),
      ...(nature === 'compte' && concernes.length === 1 && restantes.length === 0 ? { indice: `L'une des deux parties de l'écriture est juste. Vérifie le compte choisi au ${COTE[operation.lignes.find((l) => l.cle === ecarts[0]!.cle)!.sens]}.` } : {}),
    });
    this.pasFait(constat, inscrites.length === 0);
    for (const ligne of operation.lignes) if (!this.causes.has(ligne.cle)) this.causes.set(ligne.cle, constat);
    for (const i of inscrites) if (i.cle && !this.causes.has(i.cle)) this.causes.set(i.cle, constat);
    return constat;
  }

  /* ---------- Comptes en T ---------- */

  /**
   * Comptes en T et fiches se valent. Quand un même compte existe sous les deux formes, seule la plus complète
   * est corrigée : reporter ses comptes en T sur des fiches ne doit pas doubler les montants.
   */
  private comptesRetenus(): CompteLu[] {
    const lus = this.elements.flatMap((e) => (e.type === 'compteT' ? [lireCompteT(e)] : e.type === 'fiche' ? [lireFiche(e)] : []));
    const poids = (liste: CompteLu[]) => liste.reduce((t, c) => t + c.lignes.filter((l) => l.debit.trim() || l.credit.trim()).length, 0);
    const parCompte = new Map<string, CompteLu[]>();
    for (const lu of lus) {
      const cle = reconnaitreCompte(lu.numero, lu.intitule, this.r.comptes)?.cle ?? lu.id;
      parCompte.set(cle, [...(parCompte.get(cle) ?? []), lu]);
    }
    const ecartes = new Set<CompteLu>();
    for (const liste of parCompte.values()) {
      const [fiches, enT] = [liste.filter((c) => c.fiche), liste.filter((c) => !c.fiche)];
      if (fiches.length === 0 || enT.length === 0) continue;
      const garderFiches = poids(fiches) >= poids(enT) && poids(fiches) > 0;
      for (const c of garderFiches ? enT : fiches) ecartes.add(c);
      if (poids(fiches) > 0 && poids(enT) > 0) {
        this.remarques.add(`Le compte ${liste[0]!.intitule || liste[0]!.numero} existe en T et en fiche. Seul ${garderFiches ? 'la fiche a été corrigée' : 'le compte en T, plus complet, a été corrigé'}.`.replace('Seul la', 'Seule la'));
      }
    }
    return lus.filter((c) => !ecartes.has(c));
  }

  private comptes() {
    const report = this.r.travaux.includes('journal');
    const parCle = new Map<string, CompteLu[]>();
    const inscrites: Inscription[] = [];
    for (const element of this.comptesRetenus()) {
      const compte = reconnaitreCompte(element.numero, element.intitule, this.r.comptes);
      const etiquette = [element.numero, element.intitule].map((t) => t.trim()).filter(Boolean).join(' ') || 'compte sans nom';
      if (compte) parCle.set(compte.cle, [...(parCle.get(compte.cle) ?? []), element]);
      if (compte && report && this.r.numerosExiges && !element.numero.trim()) this.remarques.add('Au grand livre, indique aussi le numéro de chaque compte.');
      for (const ligne of element.lignes) {
        for (const [sens, saisie, ref] of [['D', ligne.debit, ligne.refD], ['C', ligne.credit, ligne.refC]] as const) {
          const montant = lireMontant(saisie);
          if (montant === null) continue;
          if (Number.isNaN(montant)) this.remarques.add(`Dans le compte ${etiquette}, « ${saisie} » n'est pas un montant lisible.`);
          else inscrites.push({ cle: compte?.cle, etiquette, sens, montant, numero: ref.replace(/\D/g, ''), elementId: element.id });
        }
      }
    }

    const attendus = mouvements(this.r);
    const libres = [...inscrites];
    const parOperation = new Map<string, Inscription[]>();
    const attribuer = (operation: string, test: (i: Inscription) => boolean) => {
      const rang = libres.findIndex(test);
      if (rang < 0) return false;
      parOperation.set(operation, [...(parOperation.get(operation) ?? []), libres.splice(rang, 1)[0]!]);
      return true;
    };
    // Du plus sûr au moins sûr : l'inscription exacte, puis le même numéro, puis le même montant.
    const passes: ((m: (typeof attendus)[number]) => (i: Inscription) => boolean)[] = [
      (m) => (i) => i.cle === m.cle && i.sens === m.sens && i.montant === m.montant && (!i.numero || i.numero === m.numero),
      (m) => (i) => i.cle === m.cle && i.sens === m.sens && i.montant === m.montant,
      (m) => (i) => i.montant === m.montant && i.cle === m.cle,
      (m) => (i) => i.montant === m.montant && i.numero === m.numero,
      (m) => (i) => i.numero !== '' && i.numero === m.numero && i.cle === m.cle,
      (m) => (i) => i.montant === m.montant && !i.numero,
    ];
    let restants = attendus;
    for (const passe of passes) restants = restants.filter((m) => !attribuer(m.operation, passe(m)));
    // Une écriture fausse du journal, reportée telle quelle, peut contenir un autre montant.
    for (const [operation, ecriture] of this.auJournal) {
      for (const j of ecriture) {
        const deja = (parOperation.get(operation) ?? []).filter((i) => memeInscription(i, j)).length;
        if (deja < ecriture.filter((x) => memeInscription(x, j)).length) attribuer(operation, (i) => memeInscription(i, j));
      }
    }
    // Un montant isolé, au bon endroit, dans un compte où un seul mouvement manque.
    for (const m of restants) {
      if (restants.filter((x) => x.cle === m.cle && x.sens === m.sens).length === 1) attribuer(m.operation, (i) => i.cle === m.cle && i.sens === m.sens && !i.numero);
    }

    const utilises = this.r.comptes.filter((c) => attendus.some((m) => m.cle === c.cle));
    const absents = new Set(utilises.filter((c) => !parCle.has(c.cle)).map((c) => c.cle));

    for (const { cle, montant } of this.r.ouverture) {
      const attendu = attendus.find((m) => m.operation === 'ouverture' && m.cle === cle)!;
      const ouvertes = parOperation.get('ouverture') ?? [];
      const exacte = ouvertes.find((i) => i.cle === cle);
      // Le montant est bien inscrit, mais dans un compte dont le numéro ne correspond pas.
      const autreCompte = exacte ? undefined : ouvertes.find((i) => i.cle === undefined && i.montant === montant && /^\d/.test(i.etiquette));
      const trouvee = exacte ?? autreCompte;
      const point = `ouverture:${cle}`;
      const element = `Ouverture du compte ${this.nom(cle)}`;
      if (exacte && exacte.sens === attendu.sens && exacte.montant === montant) {
        this.juste(point, element, 'comptes-ouvrir');
        continue;
      }
      const constat = this.erreur('comptes', !trouvee ? 'oubli' : autreCompte ? 'compte' : trouvee.montant !== montant ? 'montant' : 'sens', {
        cle: point,
        element,
        reponse: trouvee ? decrire(trouvee) : absents.has(cle) ? "Ce compte n'est pas ouvert" : RIEN,
        attendue: autreCompte ? `${COTE[attendu.sens]} ${this.etiquette(compteDe(this.r, cle))} ${ecrireMontant(montant)}` : `${COTE[attendu.sens]} ${ecrireMontant(montant)}`,
        explication: `${this.nom(cle)} est un poste ${attendu.sens === 'D' ? "d'actif : il commence au débit" : 'de passif : il commence au crédit'}, avec le montant du bilan de départ.`,
        competence: 'comptes-ouvrir',
        elementId: trouvee?.elementId ?? parCle.get(cle)?.[0]?.id,
      });
      // Un compte déjà utilisé sans son ouverture est une vraie erreur ; un compte vide n'est pas encore fait.
      const utilise = (parCle.get(cle) ?? []).some((e) => e.lignes.some((l) => l.debit.trim() || l.credit.trim()));
      this.pasFait(constat, !trouvee && !utilise);
      if (!this.causes.has(cle)) this.causes.set(cle, constat);
    }

    for (const operation of this.r.operations) {
      const ici = parOperation.get(operation.id) ?? [];
      const journal = this.auJournal.get(operation.id);
      const fautive = this.erreurs.find((e) => e.cle === `journal:${operation.id}`);
      if (fautive && journal && memesInscriptions(journal, ici)) {
        this.consequence(fautive, `comptes:${operation.id}`, `Report de l'opération (${operation.numero})`, 'journal-reporter-grand-livre', journal.length > 0 ? 'Grand livre : tu as reporté cette écriture fidèlement, donc les comptes concernés sont faussés.' : "Grand livre : cette opération manque aussi dans les comptes.", journal.length > 0 ? 'consequence' : 'neutre');
        continue;
      }
      this.comparerOperation('comptes', operation, ici);
    }
    if (libres.length > 0) {
      this.erreur('comptes', 'interpretation', {
        cle: 'comptes:en-trop',
        element: 'Inscriptions en trop au grand livre',
        reponse: libres.map(decrire).join(' ; '),
        attendue: "Aucun mouvement de l'énoncé ne correspond",
        explication: "Ces montants ne correspondent à aucune opération. Ils sont peut-être inscrits deux fois.",
        competence: report ? 'journal-reporter-grand-livre' : 'comptes-debiter-crediter',
        certaine: false,
        elementId: libres[0]!.elementId,
      });
      for (const i of libres) if (i.cle && !this.causes.has(i.cle)) this.causes.set(i.cle, this.erreurs.at(-1)!);
    }

    const competence = this.r.competenceSolde;
    if (!competence) return;
    const reels = soldes(this.r);
    const sansSolde: string[] = [];
    for (const compte of utilises) {
      const elements = parCle.get(compte.cle);
      const point = `solde:${compte.cle}`;
      const intitule = `Solde du compte ${compte.intitule}`;
      const reel = reels.get(compte.cle)!;
      if (!elements) {
        const cause = this.causes.get(compte.cle);
        if (cause) this.consequence(cause, point, intitule, competence, `Le compte ${compte.intitule} n'a pas de solde.`, 'neutre');
        else sansSolde.push(compte.cle);
        continue;
      }
      // Plusieurs comptes en T pour un même compte : on retient celui qui porte le solde.
      const element = elements.find((e) => lireMontant(e.solde) !== null) ?? elements[0]!;
      const propre = solde(elements.flatMap((e) => e.lignes.flatMap((l) => [{ sens: 'D' as const, montant: valeur(l.debit) }, { sens: 'C' as const, montant: valeur(l.credit) }])));
      const saisi = lireMontant(element.solde);
      if (saisi === null && reel !== 0 && !(propre === 0 && element.cloture)) {
        sansSolde.push(compte.cle);
        continue;
      }
      const montant = Math.abs(saisi ?? 0);
      const signe = element.sensSolde === 'SD' ? 1 : element.sensSolde === 'SC' ? -1 : Math.sign(propre) || 1;
      const indique = Number.isNaN(montant) ? NaN : montant * signe;
      if (!Number.isNaN(indique)) this.soldesEtudiant.set(compte.cle, indique);
      if (saisi && !element.sensSolde) this.remarques.add('Précise si chaque solde est débiteur (SD) ou créditeur (SC).');
      const cause = this.causes.get(compte.cle);
      if (indique === reel || (reel === 0 && montant === 0)) this.juste(point, intitule, competence);
      else if (indique === propre && cause) this.consequence(cause, point, intitule, competence, `Le solde du compte ${compte.intitule} est bien calculé à partir de tes montants, mais il est faussé par cette erreur.`);
      else {
        const constat = this.erreur('comptes', montant === Math.abs(propre) ? 'sens' : 'calcul', {
          cle: point,
          element: intitule,
          reponse: decrireSolde(indique, element.solde),
          attendue: decrireSolde(cause ? propre : reel) + (cause ? ' à partir de tes montants' : ''),
          explication: `La différence entre le débit et le crédit de ce compte donne ${decrireSolde(cause ? propre : reel)}. ${(cause ? propre : reel) > 0 ? 'Le débit est le plus grand.' : 'Le crédit est le plus grand.'}`,
          competence,
          elementId: element.id,
          ...(montant === Math.abs(propre) ? { regle: 'Le solde est débiteur si le total du débit est le plus grand, créditeur si le total du crédit est le plus grand.', indice: 'Le montant du solde est bon. Vérifie quel côté est le plus grand.', methode: 'Compare le total du débit et celui du crédit : le plus grand donne son nom au solde.' } : {}),
        });
        if (!cause) this.causes.set(compte.cle, constat);
      }
      for (const [total, sens] of [[element.totalD, 'D'], [element.totalC, 'C']] as const) {
        const ecrit = lireMontant(total);
        const reelTotal = element.lignes.reduce((t, l) => t + valeur(sens === 'D' ? l.debit : l.credit), 0);
        // Un total peut inclure le solde quand le compte est équilibré par la clôture.
        if (ecrit !== null && ecrit !== reelTotal && ecrit !== reelTotal + montant) this.remarques.add(`Vérifie le total du ${COTE[sens]} du compte ${compte.intitule}.`);
      }
    }
    if (sansSolde.length > 0) {
      const constat = this.erreur('comptes', 'oubli', {
        cle: 'soldes-manquants',
        element: sansSolde.length === 1 ? `Solde du compte ${this.nom(sansSolde[0]!)}` : `Solde de ${sansSolde.length} comptes`,
        reponse: RIEN,
        attendue: sansSolde.map((cle) => `${this.nom(cle)} : ${decrireSolde(reels.get(cle)!)}`).join(' ; '),
        explication: "L'énoncé demande le solde de chaque compte, avec son sens.",
        competence,
        elementId: parCle.get(sansSolde[0]!)?.[0]?.id,
        indice: 'Certains comptes n’ont pas encore de solde.',
      });
      this.pasFait(constat);
      for (const cle of sansSolde.filter((c) => !this.causes.has(c))) this.causes.set(cle, constat);
    }
  }

  /* ---------- Bilan ---------- */

  private bilan() {
    const competences = this.r.competencesBilan!;
    const attendus = postesBilan(this.r);
    const bilans = this.elements.filter((e): e is Bilan => e.type === 'bilan');
    // Avec plusieurs bilans, le dernier rempli est considéré comme la version finale.
    const bilan = bilans.findLast((b) => [...b.actif, ...b.passif].some((l) => l.genre === 'poste' && lireMontant(l.montant) !== null));
    if (bilans.length > 1) this.remarques.add("Plusieurs bilans se trouvent sur tes feuilles : seul le dernier est corrigé. Marque les autres comme brouillon.");
    if (!bilan) {
      const absent = this.erreur('bilan', 'oubli', {
        cle: 'bilan:absent',
        element: 'Bilan',
        reponse: RIEN,
        attendue: `Un bilan dont le total est de ${euros(attendus.reduce((t, p) => (RUBRIQUES[p.rubrique].cote === 'actif' ? t + p.montant : t), 0))}`,
        explication: "Le bilan demandé n'a pas été présenté.",
        competence: competences.construire,
      });
      this.pasFait(absent);
      // Chaque poste compte pour la note : un bilan absent ne vaut pas une seule petite erreur.
      for (const poste of attendus) this.points.push({ cle: `bilan:${poste.cle}`, intitule: poste.intitule, competence: competences.construire, etat: 'absent' });
      return;
    }

    const lignes = [...lireCote(bilan.actif, 'actif'), ...lireCote(bilan.passif, 'passif')];
    const libres = [...lignes];
    const trouves = new Map<string, LigneLue[]>();
    const prendre = (cle: string, ligne: LigneLue) => {
      libres.splice(libres.indexOf(ligne), 1);
      trouves.set(cle, [...(trouves.get(cle) ?? []), ligne]);
    };
    const noms = (poste: PosteBilan) => (poste.cle === CLE_RESULTAT ? ['résultat', 'bénéfice', 'perte', "résultat de l'exercice", 'bénéfice de l’exercice'] : nomsDe(compteDe(this.r, poste.cle)));
    const compteDuPoste = (poste: PosteBilan) => (poste.cle === CLE_RESULTAT ? undefined : compteDe(this.r, poste.cle));
    const score = (ligne: LigneLue, poste: PosteBilan) => {
      const numero = /^\s*(\d{2,})/.exec(ligne.intitule)?.[1];
      if (numero && compteDuPoste(poste)?.numeros.some((n) => numero.startsWith(n))) return 1;
      return ressemblance(ligne.intitule, noms(poste));
    };
    const cote = (poste: PosteBilan) => RUBRIQUES[poste.rubrique].cote;
    const restants = () => attendus.filter((p) => !trouves.has(p.cle));
    const parMeilleurNom = (filtre: (l: LigneLue, p: PosteBilan) => boolean, seuil: number) => {
      const paires = restants()
        .flatMap((poste) => libres.filter((l) => filtre(l, poste)).map((ligne) => ({ poste, ligne, note: score(ligne, poste) })))
        .filter((p) => p.note >= seuil)
        .sort((a, b) => b.note - a.note);
      for (const { poste, ligne } of paires) if (!trouves.has(poste.cle) && libres.includes(ligne)) prendre(poste.cle, ligne);
    };
    parMeilleurNom((l, p) => l.montant === p.montant && l.cote === cote(p), 0.01);
    parMeilleurNom((l, p) => l.montant === p.montant && l.cote === cote(p), 0);
    parMeilleurNom((l, p) => l.montant === p.montant, 0.01);
    // Des postes regroupés sur une ligne, ou un poste détaillé sur plusieurs lignes, restent justes.
    for (const ligne of [...libres]) {
      const groupe = sousEnsemble(restants().filter((p) => p.cle !== this.r.aCalculer && cote(p) === ligne.cote && (!ligne.rubriques || ligne.rubriques.includes(p.rubrique))), ligne.montant);
      if (groupe && groupe.length > 1) {
        libres.splice(libres.indexOf(ligne), 1);
        for (const poste of groupe) trouves.set(poste.cle, [{ ...ligne, montant: poste.montant }]);
      }
    }
    for (const poste of restants()) {
      const groupe = sousEnsemble(libres.filter((l) => l.cote === cote(poste) && score(l, poste) > 0), poste.montant);
      if (groupe && groupe.length > 1) for (const ligne of groupe) prendre(poste.cle, ligne);
    }
    parMeilleurNom((l, p) => l.cote === cote(p), 0.5);
    parMeilleurNom(() => true, 0.5);

    // Éléments étrangers au bilan.
    let causeTotal: Constat | undefined;
    for (const ligne of [...libres]) {
      const intrus = this.r.intrus.find((i) => i.montant === ligne.montant || ressemblance(ligne.intitule, nomsDe(i)) >= 0.5);
      libres.splice(libres.indexOf(ligne), 1);
      const constat = this.erreur('bilan', 'interpretation', {
        cle: intrus ? `bilan:intrus:${intrus.cle}` : `bilan:en-trop:${normaliser(ligne.intitule) || this.points.length}`,
        element: ligne.intitule || 'Ligne sans intitulé',
        reponse: `${ligne.cote === 'actif' ? "À l'actif" : 'Au passif'}, ${euros(ligne.montant)}`,
        attendue: "Absent du bilan de l'entreprise",
        explication: intrus?.explication ?? "Je n'ai pas retrouvé cet élément dans ce qui est attendu. Il est peut-être repris deux fois ou mal lu dans l'énoncé.",
        competence: intrus ? 'bilan-distinguer-emplois-ressources' : competences.construire,
        certaine: !!intrus,
        elementId: bilan.id,
      });
      causeTotal ??= constat;
    }

    const calcule = attendus.find((p) => p.cle === this.r.aCalculer);
    for (const poste of [...attendus.filter((p) => p !== calcule && p.cle !== CLE_RESULTAT), ...attendus.filter((p) => p.cle === CLE_RESULTAT), ...(calcule ? [calcule] : [])]) {
      const constat = this.poste(poste, trouves.get(poste.cle), bilan, causeTotal, lignes);
      causeTotal ??= constat;
    }

    if (attendus.length > 3 && lignes.length > 0 && lignes.every((l) => !l.rubriques)) {
      const constat = this.erreur('bilan', 'presentation', {
        cle: 'bilan:rubriques',
        element: 'Rubriques du bilan',
        reponse: 'Aucune rubrique reconnue',
        attendue: Object.values(RUBRIQUES).map((r) => r.intitule).join(', '),
        explication: "L'énoncé demande un bilan présenté par rubriques. Sans elles, je n'ai pas pu vérifier ton classement.",
        competence: competences.construire,
        elementId: bilan.id,
      });
      this.pasFait(constat, !termine(bilan));
    }

    this.totaux(bilan, competences.construire);
  }

  private poste(poste: PosteBilan, lignes: LigneLue[] | undefined, bilan: Bilan, causeTotal: Constat | undefined, toutes: LigneLue[]) {
    const competences = this.r.competencesBilan!;
    const cle = `bilan:${poste.cle}`;
    const calcule = poste.cle === this.r.aCalculer;
    const compte = poste.cle === CLE_RESULTAT ? undefined : compteDe(this.r, poste.cle);
    const explication = compte?.explication ?? 'Le résultat est la différence entre les produits et les charges. Il revient aux propriétaires : il se place dans les capitaux propres.';
    const attendue = `${RUBRIQUES[poste.rubrique].intitule}, ${euros(poste.montant)}`;
    const commun = { cle, element: poste.intitule, attendue, elementId: bilan.id };
    const final = this.r.operations.length > 0;
    // Avec un grand livre, un poste faux dans les comptes reste faux au bilan : c'est la même erreur.
    const amont = poste.cle === CLE_RESULTAT
      ? [...this.causes].find(([c]) => c !== CLE_RESULTAT && compteDe(this.r, c).nature !== 'bilan')?.[1]
      : this.causes.get(poste.cle);
    if (!lignes) {
      if (amont && !this.soldesEtudiant.has(poste.cle) && poste.cle !== CLE_RESULTAT) {
        this.consequence(amont, cle, poste.intitule, competences.construire, `Bilan : le poste ${poste.intitule} manque aussi.`, 'neutre');
        return undefined;
      }
      return this.pasFait(this.erreur('bilan', 'oubli', { ...commun, reponse: 'Ce poste est absent', explication, competence: calcule ? competences.calculer : competences.construire }), !termine(bilan));
    }
    const montant = lignes.reduce((t, l) => t + l.montant, 0);
    const mauvaise = lignes.find((l) => l.cote !== RUBRIQUES[poste.rubrique].cote || (l.rubriques && !l.rubriques.includes(poste.rubrique)));
    if (mauvaise) {
      const place = mauvaise.rubriques ? mauvaise.rubriques.map((r) => RUBRIQUES[r].intitule).join(' ou ') : mauvaise.cote === 'actif' ? 'Actif' : 'Passif';
      return this.erreur('bilan', 'classement', { ...commun, reponse: `${place}, ${euros(montant)}`, explication, competence: competences.classer[poste.rubrique] });
    }
    if (montant === poste.montant) {
      this.juste(cle, poste.intitule, calcule ? competences.calculer : final ? competences.construire : competences.classer[poste.rubrique]);
      return undefined;
    }
    if (calcule) {
      const autres = toutes.filter((l) => !lignes.includes(l));
      const propre = autres.reduce((t, l) => t + (l.cote === 'actif' ? l.montant : -l.montant), 0);
      if (causeTotal && montant === propre) {
        this.consequence(causeTotal, cle, poste.intitule, competences.calculer, `Le ${poste.intitule.toLowerCase()} est bien calculé à partir de tes montants, mais il est faussé par cette erreur.`);
        return undefined;
      }
      const [actif, dettes] = [totalDe(this.r, 'actif'), totalDe(this.r, 'passif') - poste.montant];
      return this.erreur('bilan', 'calcul', { ...commun, reponse: euros(montant), explication: `Capital = total de l'actif − total des dettes = ${ecrireMontant(actif)} − ${ecrireMontant(dettes)} = ${euros(poste.montant)}.`, competence: competences.calculer });
    }
    if (poste.cle === CLE_RESULTAT) {
      const propre = -[...this.soldesEtudiant].reduce((t, [c, s]) => (compteDe(this.r, c).nature === 'bilan' ? t : t + s), 0);
      if (amont && propre === montant) {
        this.consequence(amont, cle, poste.intitule, competences.construire, 'Bilan : le résultat est cohérent avec tes comptes de charges et de produits, mais il est faussé par cette erreur.');
        return undefined;
      }
      return this.erreur('bilan', 'calcul', { ...commun, reponse: euros(montant), explication: `${explication} Ici : ${euros(poste.montant)}.`, competence: competences.construire, regle: 'Résultat = total des produits (classe 7) − total des charges (classe 6).' });
    }
    const propre = this.soldesEtudiant.get(poste.cle);
    if (amont && propre !== undefined && Math.abs(propre) === montant) {
      this.consequence(amont, cle, poste.intitule, competences.construire, `Bilan : tu as bien repris ton solde du compte ${poste.intitule}, mais il est faussé par cette erreur.`);
      return undefined;
    }
    return this.erreur('bilan', final ? 'report' : 'montant', { ...commun, reponse: euros(montant), explication: final ? `Le bilan reprend le solde du compte ${poste.intitule} : ${euros(poste.montant)}.` : `L'énoncé donne ${euros(poste.montant)} pour ce poste.`, competence: competences.construire });
  }

  private totaux(bilan: Bilan, competence: string) {
    const manquants: string[] = [];
    for (const [nom, lignes] of [['actif', bilan.actif], ['passif', bilan.passif]] as const) {
      const propre = lignes.reduce((t, l) => (l.genre === 'poste' ? t + valeur(l.montant) : t), 0);
      const total = lignes.findLast((l) => l.genre === 'total');
      const ecrit = total ? lireMontant(total.montant) : null;
      const [cle, intitule] = [`bilan:total-${nom}`, nom === 'actif' ? "Total de l'actif" : 'Total du passif'];
      if (ecrit === null) manquants.push(intitule);
      else if (ecrit === propre) this.juste(cle, intitule, competence);
      else this.erreur('bilan', 'calcul', { cle, element: intitule, reponse: total!.montant, attendue: `${euros(propre)} à partir de tes montants`, explication: `L'addition des postes que tu as inscrits donne ${euros(propre)}.`, competence, elementId: bilan.id });
      this.sousTotaux(lignes);
    }
    if (manquants.length > 0) {
      const constat = this.erreur('bilan', 'oubli', { cle: 'bilan:totaux', element: manquants.join(' et '), reponse: RIEN, attendue: euros(totalDe(this.r, 'actif')), explication: 'Les deux totaux permettent de vérifier que le bilan est en équilibre.', competence, elementId: bilan.id });
      this.pasFait(constat);
    }
  }

  private sousTotaux(lignes: LigneBilan[]) {
    lignes.forEach((ligne, i) => {
      const ecrit = ligne.genre === 'rubrique' ? lireMontant(ligne.montant) : null;
      if (ecrit === null) return;
      let propre = 0;
      for (const suivante of lignes.slice(i + 1)) {
        if (suivante.genre !== 'poste') break;
        propre += valeur(suivante.montant);
      }
      if (propre > 0 && propre !== ecrit) this.remarques.add(`Vérifie le sous-total de la rubrique « ${ligne.intitule} ».`);
    });
  }
}

/* ---------- Fonctions de lecture ---------- */

type CompteLu = Pick<CompteT, 'id' | 'numero' | 'intitule' | 'lignes' | 'cloture' | 'totalD' | 'totalC' | 'solde' | 'sensSolde'> & { fiche: boolean };

const SOLDE = /^s(olde)?\s*\.?\s*([dc])?$/i;
/** Clôture manuelle : une case « SD » ou « SC » est un solde, et tout ce qui suit le premier trait est un total. */
function lireCompteT(element: CompteT): CompteLu {
  let { solde: montantSolde, sensSolde, totalD, totalC } = element;
  const trait = element.lignes.findIndex((l) => l.trait);
  const corps = trait < 0 ? element.lignes : element.lignes.slice(0, trait + 1);
  const pied = trait < 0 ? [] : element.lignes.slice(trait + 1);
  const relever = (ref: string, montant: string, cote: Sens) => {
    const trouve = SOLDE.exec(ref.trim());
    if (!trouve || !montant.trim()) return false;
    if (!montantSolde.trim()) {
      montantSolde = montant;
      // Le solde s'inscrit du plus petit côté : au crédit, il est débiteur.
      sensSolde ||= trouve[2] ? (trouve[2].toUpperCase() === 'D' ? 'SD' : 'SC') : cote === 'C' ? 'SD' : 'SC';
    }
    return true;
  };
  const lignes = corps.map((l) => {
    const [d, c] = [relever(l.refD, l.debit, 'D'), relever(l.refC, l.credit, 'C')];
    return { ...l, ...(d ? { refD: '', debit: '' } : {}), ...(c ? { refC: '', credit: '' } : {}) };
  });
  for (const l of pied) {
    if (!relever(l.refD, l.debit, 'D')) totalD ||= l.debit;
    if (!relever(l.refC, l.credit, 'C')) totalC ||= l.credit;
  }
  return { id: element.id, numero: element.numero, intitule: element.intitule, lignes, cloture: element.cloture || trait >= 0, totalD, totalC, solde: montantSolde, sensSolde, fiche: false };
}

function lireFiche(fiche: Fiche): CompteLu {
  const reference = ({ piece = '', libelle = '' }: LigneJournal) =>
    /\d+/.exec(piece)?.[0] ?? /\((\d+)\)/.exec(libelle)?.[1] ?? /^\s*(\d{1,2})(?=\s*([.):-]|$))/.exec(libelle)?.[1] ?? (/ouverture|initial|à nouveau|report/i.test(libelle) ? '0' : '');
  const lignes = fiche.lignes.map((l) => ({ refD: reference(l), debit: l.debit ?? '', refC: reference(l), credit: l.credit ?? '' }));
  // Sans solde final, le dernier solde de la colonne fait foi.
  const final = fiche.solde.trim() ? fiche.solde : (fiche.lignes.findLast((l) => l.solde?.trim())?.solde ?? '');
  // « 1 500 SD » : le sens peut être écrit après le montant.
  const sens = /\s*s?([dc])\.?\s*$/i.exec(final);
  const sensSolde = fiche.sensSolde || (sens ? (sens[1]!.toUpperCase() === 'D' ? 'SD' : 'SC') : '');
  return { id: fiche.id, numero: fiche.numero, intitule: fiche.intitule, lignes, cloture: false, totalD: '', totalC: '', solde: sens ? final.slice(0, sens.index) : final, sensSolde, fiche: true };
}

interface LigneLue {
  intitule: string;
  montant: number;
  cote: 'actif' | 'passif';
  rubriques: CleRubrique[] | null;
}

function lireCote(lignes: LigneBilan[], cote: 'actif' | 'passif'): LigneLue[] {
  const lues: LigneLue[] = [];
  let rubriques: CleRubrique[] | null = null;
  for (const ligne of lignes) {
    if (ligne.genre === 'rubrique') {
      rubriques = rubriquesDuTitre(ligne.intitule);
      continue;
    }
    const montant = lireMontant(ligne.montant);
    if (ligne.genre === 'poste' && montant !== null && !Number.isNaN(montant) && montant !== 0) lues.push({ intitule: ligne.intitule.trim(), montant, cote, rubriques });
  }
  return lues;
}

const CHAMPS_MONTANT = new Set(['debit', 'credit', 'solde', 'montant', 'totalD', 'totalC']);
/** Quand l'exercice le permet, un montant à un ou deux centimes du montant attendu est lu comme ce montant. */
function accepterArrondis<T extends ContenuBureau['elements'][number]>(element: T, r: Resolution): T {
  const { tolerance } = r;
  if (!tolerance) return element;
  const attendus = [...new Set([...r.ouverture.map((o) => o.montant), ...r.operations.flatMap((o) => o.lignes.map((l) => l.montant)), ...r.questions.flatMap((q) => (typeof q.attendu === 'number' ? [q.attendu] : [])), ...[...soldes(r).values()].map(Math.abs)])];
  const lire = (saisie: string) => {
    const montant = lireMontant(saisie);
    if (montant === null || Number.isNaN(montant) || attendus.includes(montant)) return saisie;
    const proche = attendus.filter((a) => a > 0 && Math.abs(a - montant) <= tolerance).sort((a, b) => Math.abs(a - montant) - Math.abs(b - montant))[0];
    return proche === undefined ? saisie : ecrireMontant(proche);
  };
  const parcourir = (valeur: unknown, montants: boolean): unknown =>
    Array.isArray(valeur)
      ? valeur.map((v) => parcourir(v, false))
      : typeof valeur === 'object' && valeur !== null
        ? Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, typeof v === 'string' ? (montants || CHAMPS_MONTANT.has(cle) ? lire(v) : v) : parcourir(v, cle === 'valeurs')]))
        : valeur;
  return parcourir(element, false) as T;
}

/** Un total écrit montre que l'étudiant considère son bilan comme fini : un poste qui manque est alors un oubli. */
const termine = (bilan: Bilan) => [...bilan.actif, ...bilan.passif].some((l) => l.genre === 'total' && l.montant.trim() !== '');

const totalDe = (r: Resolution, cote: 'actif' | 'passif') => postesBilan(r).reduce((t, p) => (RUBRIQUES[p.rubrique].cote === cote ? t + p.montant : t), 0);

const decrire = (i: Inscription) => `${i.etiquette}, ${COTE[i.sens]} ${ecrireMontant(i.montant)}`;
const decrireSolde = (montant: number, saisie = '') =>
  Number.isNaN(montant) ? saisie : montant === 0 ? 'compte soldé' : `${euros(Math.abs(montant))} ${montant > 0 ? 'débiteur (SD)' : 'créditeur (SC)'}`;

const memeInscription = (a: Inscription, b: Inscription) =>
  a.sens === b.sens && a.montant === b.montant && (a.cle || b.cle ? a.cle === b.cle : ressemblance(a.etiquette, [b.etiquette]) > 0.3 || a.etiquette.split(' ')[0] === b.etiquette.split(' ')[0]);

function memesInscriptions(a: Inscription[], b: Inscription[]) {
  if (a.length !== b.length) return false;
  const reste = [...b];
  return a.every((x) => {
    const rang = reste.findIndex((y) => memeInscription(x, y));
    if (rang < 0) return false;
    reste.splice(rang, 1);
    return true;
  });
}

function proximite(operation: OperationComptable, ecriture: Inscription[]) {
  let score = 0;
  for (const ligne of operation.lignes) {
    score += Math.max(0, ...ecriture.map((i) => (i.montant === ligne.montant ? 3 : 0) + (i.cle === ligne.cle ? (i.sens === ligne.sens ? 2 : 1) : 0)));
  }
  // Un seul compte en commun, sans aucun montant, ne suffit pas à reconnaître une opération.
  return score >= 3 ? score : 0;
}

/** Éléments dont la somme vaut exactement `total` ; `null` si aucun groupe ou si le choix est ambigu. */
function sousEnsemble<T extends { montant: number }>(liste: T[], total: number): T[] | null {
  if (liste.length > 14) return null;
  let trouve: T[] | null = null;
  for (let masque = 1; masque < 1 << liste.length; masque++) {
    let somme = 0;
    for (let i = 0; i < liste.length; i++) if (masque & (1 << i)) somme += liste[i]!.montant;
    if (somme !== total) continue;
    if (trouve) return null;
    trouve = liste.filter((_, i) => masque & (1 << i));
  }
  return trouve;
}

/** Points obtenus : une conséquence n'est jamais pénalisée une seconde fois. */
export function noter(correction: Correction) {
  const points = correction.points.filter((p) => p.etat !== 'neutre');
  const obtenus = points.filter((p) => p.etat !== 'faux' && p.etat !== 'absent').length;
  const surVingt = points.length === 0 ? 0 : Math.round((obtenus / points.length) * 40) / 2;
  return { obtenus, total: points.length, surVingt, pourcentage: points.length === 0 ? 0 : Math.round((obtenus / points.length) * 100) };
}

/** Pendant l'apprentissage, seul ce qui est déjà inscrit est vérifié : ce qui reste à faire n'est pas une erreur. */
export const erreursEnCours = (correction: Correction) => correction.erreurs.filter((e) => e.nature !== 'oubli' && e.cle !== 'bilan:rubriques');
