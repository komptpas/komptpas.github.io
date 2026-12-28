/**
 * Parcourt le site en ligne au clavier avec NVDA, un lecteur d'écran, et vérifie ce qu'il annonce.
 * Prévu pour un ordinateur Windows prêté par GitHub : NVDA y est installé juste pour l'essai.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nvda } from '@guidepup/guidepup';

const SITE = process.env.SITE ?? 'https://komptpas.github.io/';
const PORT = 9333;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const vrai = (x, message) => {
  if (!x) throw new Error(message);
};

const edge = spawn(
  join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
  [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'edge-'))}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--force-renderer-accessibility', '--start-maximized', SITE],
  { stdio: 'ignore' },
);
/** Sert seulement à changer de page et à lire l'état : tout le reste passe par le clavier. */
let ws;
let numero = 0;
async function brancher() {
  for (let i = 0; i < 60; i++) {
    const onglets = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json(), () => []);
    const page = onglets.find((o) => o.type === 'page' && o.url.startsWith(SITE));
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r) => ws.addEventListener('open', r, { once: true }));
      return;
    }
    await pause(500);
  }
  throw new Error('Edge ne répond pas');
}
const commande = (method, params = {}) =>
  new Promise((r) => {
    const id = ++numero;
    const lire = (e) => {
      const m = JSON.parse(e.data);
      if (m.id !== id) return;
      ws.removeEventListener('message', lire);
      r(m.result);
    };
    ws.addEventListener('message', lire);
    ws.send(JSON.stringify({ id, method, params }));
  });
const page = async (expression) => (await commande('Runtime.evaluate', { expression, returnByValue: true })).result?.value;
const aller = async (adresse) => {
  await page(`location.hash = ${JSON.stringify(adresse)}`);
  await pause(1500);
};
/** Place le curseur du clavier dans la page, pour ne pas partir dans les menus d'Edge. */
const partirDe = async (nom) => {
  await commande('Page.bringToFront');
  await page(`[...document.querySelectorAll('button, a')].find((b) => (b.getAttribute('aria-label') || b.innerText).trim().startsWith(${JSON.stringify(nom)}))?.focus()`);
  await pause(900);
};
const dit = async () => (await nvda.lastSpokenPhrase()).replace(/\s+/g, ' ');
/** Appuie sur une touche jusqu'à entendre ce qu'on cherche. */
async function jusqua(touche, motif, max) {
  const entendu = [];
  for (let i = 0; i < max; i++) {
    await nvda.press(touche);
    const t = await dit();
    entendu.push(t);
    if (motif.test(t)) return t;
  }
  throw new Error(`${motif} jamais annoncé. Entendu : ${entendu.join(' ¦ ').slice(0, 500)}`);
}

const lignes = [];
let echecs = 0;
const etape = async (nom, action) => {
  try {
    const d = await action();
    lignes.push(`OK ${nom}${d ? ` : ${d}` : ''}`);
  } catch (e) {
    echecs++;
    lignes.push(`ÉCHEC ${nom} : ${e.message.slice(0, 700)}`);
  }
  console.log(lignes.at(-1));
};

try {
  await brancher();
  await pause(2000);
  await nvda.start();
  await commande('Page.bringToFront');
  await pause(1500);
  await etape('champ du prénom annoncé et rempli', async () => {
    // Le curseur est déjà dans le champ à l'ouverture : on avance d'un cran, puis on revient.
    await jusqua('Tab', /Créer mon profil/, 12);
    const t = await jusqua('Shift+Tab', /appelles-tu/i, 2);
    await nvda.type('Essai');
    await nvda.press('Enter');
    await pause(2000);
    vrai(await page("!!document.querySelector('nav')"), 'profil non créé');
    return t;
  });
  await etape('les dix entrées du menu', async () => {
    const attendues = ['Accueil', 'Mes cours', 'Exercices', 'Examens', 'Mes erreurs', 'Ma progression', 'Favoris et à refaire', 'Plan comptable', 'Notes et brouillons', 'Paramètres et données'];
    await commande('Page.reload');
    await pause(2500);
    // Petit écran : le menu s'ouvre avec un bouton. Grand écran : il est déjà visible.
    if (await page("[...document.querySelectorAll('button')].some((b) => b.getAttribute('aria-label') === 'Ouvrir le menu' && b.getClientRects().length > 0)")) {
      await partirDe('Ouvrir le menu');
      await nvda.press('Enter');
      await pause(1200);
    } else await partirDe('Accueil');
    const entendu = await nvda.spokenPhraseLog().then((l) => l.slice(-3));
    for (let i = 0; i < 12; i++) {
      await nvda.press('Tab');
      entendu.push(await dit());
    }
    const tout = entendu.join(' ¦ ');
    const absentes = attendues.filter((a) => !tout.includes(a));
    vrai(!absentes.length, `non annoncées : ${absentes.join(', ')}. Entendu : ${tout.slice(0, 500)}`);
    await nvda.press('Escape');
    return entendu.filter((t) => attendues.some((a) => t.includes(a))).slice(0, 4).join(' ¦ ');
  });
  await etape('titre principal des pages', async () => {
    const titres = [];
    for (const a of ['#/exercices', '#/examens', '#/plan-comptable', '#/parametres']) {
      await aller(a);
      await partirDe('Accueil');
      await nvda.press('Control+Home');
      titres.push(await jusqua('h', /level 1/i, 6));
    }
    return titres.join(' ¦ ');
  });
  await etape('boîte de sauvegarde', async () => {
    await aller('#/parametres');
    await partirDe('Créer une sauvegarde');
    await nvda.press('Enter');
    await pause(1500);
    const annonce = (await nvda.spokenPhraseLog()).slice(-6).join(' ¦ ');
    vrai(/dialog/i.test(annonce), `boîte non annoncée : ${annonce.slice(0, 400)}`);
    await nvda.press('Escape');
    await pause(500);
    if (await page("!!document.querySelector('dialog[open]')")) await nvda.press('Escape');
    vrai(!(await page("!!document.querySelector('dialog[open]')")), 'la boîte ne se ferme pas avec Échap');
    return annonce.slice(annonce.search(/[^¦]*dialog/i)).slice(0, 200);
  });
  await etape('compte en T au clavier', async () => {
    await aller('#/notes');
    await page("[...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Nouvelles feuilles libres').click()");
    await pause(2500);
    vrai(await page("!!document.querySelector('.feuille-cadre')"), 'bureau non ouvert');
    await partirDe('Outils');
    await nvda.press('Shift+Tab');
    await jusqua('Tab', /Outils/, 2);
    await nvda.press('Enter');
    await pause(1000);
    await jusqua('Tab', /Compte en T\b/, 20);
    await nvda.press('Enter');
    await pause(1500);
    vrai((await page("document.querySelectorAll('.element').length")) === 1, `compte non créé. Annonce : ${await dit()}`);
    const cases = [];
    for (let i = 0; i < 6; i++) {
      await nvda.press('Tab');
      cases.push(await dit());
    }
    vrai(/Nom du compte|D[ée]bit, ligne 1/i.test(cases.join(' ')), `cases non annoncées : ${cases.join(' ¦ ').slice(0, 500)}`);
    return cases.join(' ¦ ').slice(0, 300);
  });
} catch (e) {
  echecs++;
  lignes.push(`ÉCHEC avant les essais : ${e.message.slice(0, 500)}`);
}
const resume = ['NVDA avec Edge', ...lignes].join('\n');
console.log(`::${echecs ? 'error' : 'notice'} title=lecteur d'écran::${resume.replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A')}`);
await Promise.race([nvda.stop().catch(() => {}), pause(8000)]);
edge.kill();
process.exit(echecs ? 1 : 0);
