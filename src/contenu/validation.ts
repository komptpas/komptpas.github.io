/**
 * Contrôle complet d'un contenu avant utilisation. Un fichier importé n'est jamais considéré comme fiable :
 * la moindre anomalie le refuse en entier, y compris un bilan qui n'est pas en équilibre.
 */
import { anomalies } from '../metier/exercices/generation';
import { RUBRIQUES } from '../metier/exercices/comptabilite';
import type { Resolution } from '../metier/exercices/types';
import { FORMAT_COURS, NIVEAUX, VERSION_FORMAT_COURS, type Paquet, type Rubrique } from './types';

export class ErreurContenu extends Error {
  constructor(
    message: string,
    /** Endroit exact de l'anomalie, utile à la personne qui prépare le fichier. */
    readonly detail = '',
  ) {
    super(message);
    this.name = 'ErreurContenu';
  }
}

type Objet = Record<string, unknown>;
const TEXTE_MAX = 20_000;
const IMAGE_MAX = 3_000_000;
const IDENTIFIANT = /^[a-z0-9][a-z0-9.-]{0,99}$/;

export const enCentimes = (montant: number) => Math.round(montant * 100);
export const totalRubriques = (rubriques: Rubrique[]) =>
  rubriques.reduce((total, { lignes }) => total + lignes.reduce((somme, l) => somme + enCentimes(l.montant), 0), 0);

export function lirePaquet(texte: string): Paquet {
  let valeur: unknown;
  try {
    valeur = JSON.parse(texte);
  } catch {
    throw new ErreurContenu("Ce fichier n'est pas un fichier de cours KOMPT'PAS, ou il est endommagé.");
  }
  return validerPaquet(valeur);
}

export function validerPaquet(valeur: unknown): Paquet {
  if (!estObjet(valeur) || valeur.format !== FORMAT_COURS || !Number.isInteger(valeur.versionFormat)) {
    throw new ErreurContenu("Ce fichier n'est pas un fichier de cours KOMPT'PAS, ou il est endommagé.");
  }
  if ((valeur.versionFormat as number) > VERSION_FORMAT_COURS) {
    throw new ErreurContenu(
      "Ce fichier de cours demande une version plus récente de KOMPT'PAS. Recharge le site pour vérifier si une mise à jour est disponible, puis réessaie.",
    );
  }
  new Controle(valeur).tout();
  return valeur as unknown as Paquet;
}

class Controle {
  private readonly sources = new Set<string>();
  private readonly identifiants = new Set<string>();

  constructor(private readonly paquet: Objet) {}

  tout() {
    const p = this.paquet;
    exiger((p.versionFormat as number) >= 1, 'versionFormat');
    identifiant(p.id, 'id');
    exiger(Number.isSafeInteger(p.revision) && (p.revision as number) >= 1, 'revision');
    texte(p.titre, 'titre');
    liste(p.sources, 'sources').forEach((source, i) => this.source(source, `sources[${i}]`));
    liste(p.comptes, 'comptes').forEach((compte, i) => {
      const o = objet(compte, `comptes[${i}]`);
      exiger(typeof o.numero === 'string' && /^\d{2,10}$/.test(o.numero), `comptes[${i}].numero`);
      texte(o.intitule, `comptes[${i}].intitule`);
    });
    liste(p.matieres, 'matieres').forEach((matiere, i) => {
      const ou = `matieres[${i}]`;
      const m = objet(matiere, ou);
      this.unique('matiere', m.id, ou);
      exiger(NIVEAUX.includes(m.niveau as never), `${ou}.niveau`);
      texte(m.titre, `${ou}.titre`);
      liste(m.chapitres, `${ou}.chapitres`).forEach((c, j) => this.chapitre(c, `${ou}.chapitres[${j}]`, m.id as string));
      if (m.examens !== undefined) liste(m.examens, `${ou}.examens`).forEach((e, j) => this.examen(e, `${ou}.examens[${j}]`, m.id as string));
    });
  }

  private source(valeur: unknown, ou: string) {
    const s = objet(valeur, ou);
    identifiant(s.id, `${ou}.id`);
    exiger(!this.sources.has(s.id as string), `${ou}.id en double`);
    this.sources.add(s.id as string);
    exiger(s.type === 'officiel' || s.type === 'syllabus', `${ou}.type`);
    texte(s.titre, `${ou}.titre`);
    // Seuls des liens web chiffrés sont acceptés : aucun « javascript: » ne peut être introduit.
    if (s.url !== undefined) exiger(typeof s.url === 'string' && /^https:\/\/[^\s]+$/.test(s.url), `${ou}.url`);
    if (s.verifieLe !== undefined) exiger(typeof s.verifieLe === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.verifieLe), `${ou}.verifieLe`);
    if (s.empreinte !== undefined) exiger(typeof s.empreinte === 'string' && /^[0-9a-f]{64}$/.test(s.empreinte), `${ou}.empreinte`);
  }

  private chapitre(valeur: unknown, ou: string, matiere: string) {
    const c = objet(valeur, ou);
    this.unique(`chapitre ${matiere}`, c.id, ou);
    exiger(Number.isSafeInteger(c.numero) && (c.numero as number) >= 0, `${ou}.numero`);
    texte(c.titre, `${ou}.titre`);
    if (c.resume !== undefined) texte(c.resume, `${ou}.resume`);
    this.pages(c.pages, ou);
    liste(c.notions, `${ou}.notions`).forEach((notion, i) => {
      const chemin = `${ou}.notions[${i}]`;
      const n = objet(notion, chemin);
      this.unique('notion', n.id, chemin);
      texte(n.titre, `${chemin}.titre`);
      origine(n.origine, chemin);
      this.pages(n.pages, chemin);
      liste(n.competences, `${chemin}.competences`).forEach((competence, j) => {
        const k = objet(competence, `${chemin}.competences[${j}]`);
        this.unique('competence', k.id, `${chemin}.competences[${j}]`);
        texte(k.intitule, `${chemin}.competences[${j}].intitule`);
      });
      this.blocs(n.blocs, `${chemin}.blocs`);
    });
    liste(c.exercices, `${ou}.exercices`).forEach((exercice, i) => this.exercice(exercice, `${ou}.exercices[${i}]`));
  }

  /** Un examen sans solution vérifiable, ou rattaché à un chapitre inconnu, est refusé. */
  private examen(valeur: unknown, ou: string, matiere: string) {
    const e = objet(valeur, ou);
    this.exercice(e, ou);
    exiger(['interrogation', 'synthese', 'blanc'].includes(e.type as string), `${ou}.type`);
    texte(e.description, `${ou}.description`);
    const chapitres = liste(e.chapitreIds, `${ou}.chapitreIds`);
    exiger(chapitres.length > 0 && chapitres.every((c) => this.identifiants.has(`chapitre ${matiere}/${String(c)}`)), `${ou}.chapitreIds`);
    const a = objet(e.autorisations, `${ou}.autorisations`);
    exiger(typeof a.plan === 'boolean' && typeof a.calculatrice === 'boolean', `${ou}.autorisations`);
    exiger(e.resolution !== undefined, `${ou}.resolution absente`);
  }

  private exercice(valeur: unknown, chemin: string) {
    const e = objet(valeur, chemin);
    this.unique('exercice', e.id, chemin);
    texte(e.numero, `${chemin}.numero`);
    texte(e.titre, `${chemin}.titre`);
    origine(e.origine, chemin);
    this.pages(e.pages, chemin);
    liste(e.competences, `${chemin}.competences`).forEach((k, j) => identifiant(k, `${chemin}.competences[${j}]`));
    this.blocs(e.enonce, `${chemin}.enonce`);
    if (e.annexes !== undefined) {
      const vues = new Set<unknown>();
      liste(e.annexes, `${chemin}.annexes`).forEach((annexe, j) => {
        const ici = `${chemin}.annexes[${j}]`;
        const a = objet(annexe, ici);
        identifiant(a.id, `${ici}.id`);
        exiger(!vues.has(a.id), `${ici}.id en double`);
        vues.add(a.id);
        texte(a.titre, `${ici}.titre`);
        exiger(['facture', 'extrait', 'balance', 'document'].includes(a.genre as string), `${ici}.genre`);
        const pages = liste(a.pages, `${ici}.pages`);
        exiger(pages.length > 0, `${ici}.pages`);
        pages.forEach((page, k) => this.blocs(page, `${ici}.pages[${k}]`));
      });
    }
    if (e.remarque !== undefined) texte(e.remarque, `${chemin}.remarque`);
    if (e.corrige !== undefined) {
      const corrige = objet(e.corrige, `${chemin}.corrige`);
      exiger(corrige.auteur === 'professeur' || corrige.auteur === 'komptpas', `${chemin}.corrige.auteur`);
      this.blocs(corrige.blocs, `${chemin}.corrige.blocs`);
    }
    if (e.resolution !== undefined) this.resolution(e.resolution, `${chemin}.resolution`);
  }

  /** Une solution structurée est relue champ par champ, puis contrôlée comme un exercice généré. */
  private resolution(valeur: unknown, ou: string) {
    const r = objet(valeur, ou);
    exiger([1, 2, 3, 4, 5].includes(r.difficulte as number), `${ou}.difficulte`);
    exiger(Number.isSafeInteger(r.duree) && (r.duree as number) >= 1 && (r.duree as number) <= 600, `${ou}.duree`);
    texte(r.consigne, `${ou}.consigne`);
    liste(r.methode, `${ou}.methode`).forEach((etape) => texte(etape, `${ou}.methode`));
    const s = objet(r.solution, `${ou}.solution`);
    const montant = (m: unknown) => exiger(Number.isSafeInteger(m) && (m as number) >= 0, `${ou} : montant`);
    const textes = (v: unknown) => liste(v, ou).forEach((t) => texte(t, ou));
    const cles = new Set<unknown>();
    for (const compte of liste(s.comptes, ou)) {
      const c = objet(compte, ou);
      texte(c.cle, ou);
      texte(c.intitule, ou);
      texte(c.explication, ou);
      textes(c.numeros);
      textes(c.alias);
      exiger(['bilan', 'charge', 'produit'].includes(c.nature as string), `${ou} : nature`);
      exiger(c.nature !== 'bilan' || Object.hasOwn(RUBRIQUES, c.rubrique as string), `${ou} : rubrique`);
      cles.add(c.cle);
    }
    for (const depart of liste(s.ouverture, ou)) {
      const d = objet(depart, ou);
      exiger(cles.has(d.cle), `${ou} : compte inconnu`);
      montant(d.montant);
    }
    if (s.aCalculer !== undefined) exiger(cles.has(s.aCalculer), `${ou} : compte inconnu`);
    for (const operation of liste(s.operations, ou)) {
      const o = objet(operation, ou);
      for (const champ of ['id', 'numero', 'date', 'libelle', 'enonce', 'explication', 'competence']) texte(o[champ], ou);
      for (const ligne of liste(o.lignes, ou)) {
        const l = objet(ligne, ou);
        exiger(cles.has(l.cle) && (l.sens === 'D' || l.sens === 'C'), `${ou} : ligne`);
        montant(l.montant);
      }
    }
    for (const intrus of liste(s.intrus, ou)) {
      const i = objet(intrus, ou);
      for (const champ of ['cle', 'intitule', 'explication']) texte(i[champ], ou);
      textes(i.alias);
      montant(i.montant);
    }
    for (const question of liste(s.questions, ou)) {
      const q = objet(question, ou);
      for (const champ of ['id', 'intitule', 'explication', 'competence']) texte(q[champ], ou);
      if (q.choix !== undefined) textes(q.choix);
      if (typeof q.attendu === 'number') montant(q.attendu);
      else textes(q.attendu);
      if (q.donnee !== undefined) exiger(Number.isSafeInteger(q.donnee), ou);
      if (q.formule !== undefined) {
        for (const terme of liste(q.formule, ou)) {
          const f = objet(terme, ou);
          texte(f.question, ou);
          exiger(f.signe === 1 || f.signe === -1, ou);
        }
      }
    }
    exiger(liste(s.travaux, ou).every((t) => ['journal', 'comptes', 'bilan'].includes(t as string)), `${ou}.travaux`);
    exiger(typeof s.numerosExiges === 'boolean', `${ou}.numerosExiges`);
    if (s.tolerance !== undefined) exiger([1, 2, 3, 4, 5].includes(s.tolerance as number), `${ou}.tolerance`);
    if (s.competenceSolde !== undefined) texte(s.competenceSolde, ou);
    if ((s.travaux as string[]).includes('bilan')) {
      const b = objet(s.competencesBilan, `${ou}.competencesBilan`);
      const classer = objet(b.classer, ou);
      for (const rubrique of Object.keys(RUBRIQUES)) texte(classer[rubrique], ou);
      texte(b.calculer, ou);
      texte(b.construire, ou);
    }
    const defauts = anomalies(s as unknown as Resolution);
    exiger(defauts.length === 0, `${ou} : ${defauts[0]}`);
  }

  private blocs(valeur: unknown, ou: string, profondeur = 0) {
    exiger(profondeur < 4, `${ou} trop imbriqué`);
    liste(valeur, ou).forEach((bloc, i) => {
      const chemin = `${ou}[${i}]`;
      const b = objet(bloc, chemin);
      switch (b.type) {
        case 'texte':
        case 'retenir':
        case 'attention':
          texte(b.texte, chemin);
          break;
        case 'liste':
          liste(b.elements, chemin).forEach((element) => texte(element, chemin));
          break;
        case 'definition':
          texte(b.terme, chemin);
          texte(b.texte, chemin);
          break;
        case 'regle':
          texte(b.texte, chemin);
          exiger(this.sources.has(b.source as string), `${chemin}.source inconnue`);
          if (b.periode !== undefined) texte(b.periode, chemin);
          break;
        case 'tableau': {
          texte(b.legende, chemin);
          const entetes = liste(b.entetes, chemin);
          exiger(entetes.length > 0, `${chemin}.entetes`);
          entetes.forEach((entete) => texte(entete, chemin));
          for (const ligne of liste(b.lignes, chemin)) {
            const cellules = liste(ligne, chemin);
            exiger(cellules.length === entetes.length, `${chemin} : nombre de colonnes`);
            cellules.forEach((cellule) => exiger(typeof cellule === 'string' && cellule.length <= TEXTE_MAX, chemin));
          }
          break;
        }
        case 'bilan': {
          texte(b.titre, chemin);
          const cotes = [b.actif, b.passif].map((cote) => {
            for (const rubrique of liste(cote, chemin)) {
              const r = objet(rubrique, chemin);
              texte(r.intitule, chemin);
              for (const ligne of liste(r.lignes, chemin)) {
                const l = objet(ligne, chemin);
                texte(l.intitule, chemin);
                const montant = l.montant as number;
                exiger(Number.isFinite(montant) && Math.abs(montant * 100 - enCentimes(montant)) < 1e-4, `${chemin} : montant`);
              }
            }
            return totalRubriques(cote as Rubrique[]);
          });
          exiger(cotes[0] === cotes[1], `${chemin} : l'actif et le passif sont différents`);
          break;
        }
        case 'image':
          texte(b.description, chemin);
          // Image contenue dans le fichier : aucun lien extérieur, et pas de SVG, qui peut contenir du code.
          exiger(typeof b.donnees === 'string' && b.donnees.length <= IMAGE_MAX && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(b.donnees), `${chemin} : image`);
          break;
        case 'exemple':
          texte(b.titre, chemin);
          this.blocs(b.enonce, `${chemin}.enonce`, profondeur + 1);
          liste(b.etapes, `${chemin}.etapes`).forEach((etape, j) => {
            const e = objet(etape, `${chemin}.etapes[${j}]`);
            texte(e.titre, `${chemin}.etapes[${j}].titre`);
            this.blocs(e.blocs, `${chemin}.etapes[${j}].blocs`, profondeur + 1);
          });
          break;
        default:
          exiger(false, `${chemin} : type inconnu`);
      }
    });
  }

  private pages(valeur: unknown, ou: string) {
    if (valeur === undefined) return;
    const p = objet(valeur, `${ou}.pages`);
    exiger(this.sources.has(p.source as string), `${ou}.pages.source inconnue`);
    exiger(Number.isSafeInteger(p.debut) && (p.debut as number) >= 1, `${ou}.pages.debut`);
    if (p.fin !== undefined) exiger(Number.isSafeInteger(p.fin) && (p.fin as number) >= (p.debut as number), `${ou}.pages.fin`);
  }

  private unique(genre: string, id: unknown, ou: string) {
    identifiant(id, `${ou}.id`);
    const cle = `${genre}/${id as string}`;
    exiger(!this.identifiants.has(cle), `${ou}.id en double`);
    this.identifiants.add(cle);
  }
}

function estObjet(valeur: unknown): valeur is Objet {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}
function objet(valeur: unknown, ou: string): Objet {
  exiger(estObjet(valeur), ou);
  return valeur;
}
function liste(valeur: unknown, ou: string): unknown[] {
  exiger(Array.isArray(valeur) && valeur.length <= 5000, ou);
  return valeur;
}
function texte(valeur: unknown, ou: string) {
  exiger(typeof valeur === 'string' && valeur.trim() !== '' && valeur.length <= TEXTE_MAX, ou);
}
function identifiant(valeur: unknown, ou: string) {
  exiger(typeof valeur === 'string' && IDENTIFIANT.test(valeur), ou);
}
function origine(valeur: unknown, ou: string) {
  exiger(valeur === 'komptpas' || valeur === 'syllabus', `${ou}.origine`);
}
function exiger(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new ErreurContenu("Ce fichier de cours contient une erreur et n'a pas été importé.", detail);
}
