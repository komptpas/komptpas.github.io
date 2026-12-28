/**
 * Met le site en ligne : tests, construction, contrôle du contenu, puis envoi de `dist` dans la
 * branche `main`, que GitHub Pages publie. Le code reste dans la branche `code`.
 * Rien n'est envoyé si une étape échoue.
 *
 * node scripts/publier.mjs [fichier.kpcours privé à chercher dans le site]
 */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const racine = join(import.meta.dirname, '..');
const npm = (commande) => execSync(`npm ${commande}`, { cwd: racine, stdio: 'inherit' });
const git = (...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8' }).trim();

if (git('status', '--porcelain')) throw new Error('Des modifications ne sont pas enregistrées dans Git. Enregistre-les avant de publier.');
npm('audit --omit=dev --audit-level=high');
npm('test');
npm('run build');
execFileSync(process.execPath, [join(racine, 'scripts/verifier-publication.mjs'), ...process.argv.slice(2)], { cwd: racine, stdio: 'inherit' });

const version = git('rev-parse', '--short', 'HEAD');
const dossier = join(mkdtempSync(join(tmpdir(), 'komptpas-')), 'site');
git('fetch', 'origin', 'main');
git('worktree', 'add', '--detach', dossier, 'origin/main');
try {
  // Les fichiers doivent arriver à l'identique : aucune conversion des fins de ligne.
  const site = (...args) => git('-C', dossier, '-c', 'core.autocrlf=false', ...args);
  for (const nom of readdirSync(dossier)) if (nom !== '.git') rmSync(join(dossier, nom), { recursive: true });
  cpSync(join(racine, 'dist'), dossier, { recursive: true });
  // Sans ce fichier, GitHub transformerait le site avant de le publier.
  writeFileSync(join(dossier, '.nojekyll'), '');
  site('add', '-A');
  if (site('status', '--porcelain')) {
    site('commit', '-q', '-m', `Site construit depuis ${version}`, '-m', git('log', '-1', '--format=%(trailers:key=Co-Authored-By)'));
    site('push', 'origin', 'HEAD:main');
    console.log(`Version ${version} envoyée. GitHub la met en ligne en une ou deux minutes.`);
  } else console.log('Le site en ligne est déjà à jour.');
} finally {
  git('worktree', 'remove', '--force', dossier);
}
