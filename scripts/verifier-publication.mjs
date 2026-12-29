/**
 * Refuse la publication si un contenu privé ou personnel se trouve dans le projet ou dans le site construit.
 *
 *   node scripts/verifier-publication.mjs
 *   node scripts/verifier-publication.mjs ../contenus-prives/comptabilite-b1.kpcours ../contenus-prives/comptabilite-b2.kpcours
 *
 * Les textes privés sont reconnus par leur empreinte, sans le fichier privé, qui ne quitte pas l'étudiant.
 * Avec ces fichiers, ils sont aussi cherchés mot à mot. Pour compléter les empreintes : ajouter --empreintes.
 * Les anciennes empreintes sont gardées : un texte retiré d'un cours reste privé.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const IGNORES = new Set(['node_modules', '.git']);
const INTERDITS = /\.(pdf|kpcours|komptpas|docx?|xlsx?|pptx?|env|pem|key)$|^\.env/i;
const TEXTE = /\.(tsx?|mjs|js|json|css|html|md|ya?ml|svg)$/i;
// Les fichiers de tiers, comme les licences, contiennent légitimement des adresses de contact.
const DE_TIERS = /^(dist|package-lock\.json)/;
const SUSPECTS = [
  [/[A-Za-z]:\\+Users\\+\w+|\/(?:home|Users)\/\w+\//, "chemin d'un ordinateur personnel"],
  [/[\w.+-]+@(?!example\.)[\w-]+\.(?:com|be|fr|net|org|eu)\b/i, 'adresse électronique'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9_-]{20,}/, 'clé secrète'],
];
const defauts = [];

function* parcourir(dossier) {
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    if (IGNORES.has(e.name)) continue;
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) yield* parcourir(chemin);
    else yield relative('.', chemin).split(sep).join('/');
  }
}

const fichiers = [...parcourir('.')];
for (const f of fichiers) {
  if (INTERDITS.test(f.split('/').at(-1))) defauts.push(`${f} : ce type de fichier ne doit pas être publié`);
  if (!TEXTE.test(f) || DE_TIERS.test(f)) continue;
  const contenu = readFileSync(f, 'utf8');
  for (const [motif, nom] of SUSPECTS) if (motif.test(contenu)) defauts.push(`${f} : ${nom}`);
}

// Seuls les contenus rédigés pour KOMPT'PAS sont publiables.
for (const f of fichiers.filter((x) => x.startsWith('src/contenus/') && x.endsWith('.json'))) {
  for (const m of JSON.parse(readFileSync(f, 'utf8')).matieres ?? []) {
    for (const e of [...(m.examens ?? []), ...m.chapitres.flatMap((c) => c.exercices ?? [])]) {
      if (e.origine !== 'komptpas') defauts.push(`${f} : « ${e.id} » ne vient pas de KOMPT'PAS`);
    }
  }
}

if (!existsSync('dist/index.html')) defauts.push('dist : construis le site avant ce contrôle (npm run build)');

const normal = (t) => t.replace(/\\u([\da-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\s+/g, ' ');
const publies = fichiers.filter((f) => TEXTE.test(f) && !f.startsWith('dist/pdfjs/')).map((f) => [f, normal(readFileSync(f, 'utf8'))]);

const EMPREINTES = 'scripts/empreintes-privees.json';
/** Empreinte des seuls lettres et chiffres : ni les guillemets ni la ponctuation ne la changent. */
const empreinte = (t) => createHash('sha256').update(t.replace(/\\[nt]/g, ' ').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()).digest('hex');
const connues = new Set(existsSync(EMPREINTES) ? JSON.parse(readFileSync(EMPREINTES, 'utf8')) : []);
if (connues.size === 0) defauts.push(`${EMPREINTES} : liste absente ou vide`);
for (const [f, contenu] of publies) {
  for (const [texte] of contenu.matchAll(/"(?:[^"\\]|\\.){45,}"|'(?:[^'\\]|\\.){45,}'|`(?:[^`\\]|\\.){45,}`/g)) {
    if (connues.has(empreinte(texte))) defauts.push(`${f} : texte privé reconnu « ${texte.slice(1, 40)}… »`);
  }
}

const prives = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (prives.length > 0) {
  const phrases = new Set();
  const visiter = (v, cle) => {
    if (typeof v === 'string') {
      if (['texte', 'titre', 'consigne', 'methode'].includes(cle) && v.length >= 45) phrases.add(normal(JSON.stringify(v).slice(1, -1)));
    } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visiter(x, Array.isArray(v) ? cle : k);
  };
  // Les exercices seulement : un chapitre privé peut reprendre un texte publié par KOMPT'PAS.
  for (const prive of prives) for (const m of JSON.parse(readFileSync(prive, 'utf8')).matieres) for (const c of m.chapitres) for (const e of c.exercices ?? []) visiter(e.enonce, '');
  for (const p of phrases) for (const [f, contenu] of publies) if (contenu.includes(p)) defauts.push(`${f} : texte du fichier privé « ${p.slice(0, 50)}… »`);
  if (process.argv.includes('--empreintes')) writeFileSync(EMPREINTES, `${JSON.stringify([...new Set([...connues, ...[...phrases].map(empreinte)])].sort(), null, 1)}\n`);
  else if ([...phrases].some((p) => !connues.has(empreinte(p)))) defauts.push(`${EMPREINTES} : à renouveler avec --empreintes`);
  console.log(`${phrases.size} textes privés cherchés dans ${publies.length} fichiers.`);
}

if (defauts.length > 0) {
  console.error(`Publication refusée :\n- ${[...new Set(defauts)].join('\n- ')}`);
  process.exit(1);
}
console.log(`Aucun contenu privé trouvé dans ${fichiers.length} fichiers.`);
