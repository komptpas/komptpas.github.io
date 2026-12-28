/**
 * Essaie le site en ligne dans un vrai navigateur, avec des données inventées.
 *
 *   node essais/navigateurs.mjs <chrome|edge|firefox|safari> creer <dossier>
 *   node essais/navigateurs.mjs <chrome|edge|firefox|safari> restaurer <dossier>
 *
 * « creer » remplit un profil et dépose sa sauvegarde chiffrée dans le dossier.
 * « restaurer » la reprend sur un autre ordinateur, compare toutes les données, puis essaie
 * les raccourcis, le PDF, l'impression et une nouvelle sauvegarde.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, platform, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [nomNavigateur, mode, dossierDonne] = process.argv.slice(2);
const SITE = process.env.SITE ?? 'https://komptpas.github.io/';
const dossier = resolve(dossierDonne);
mkdirSync(dossier, { recursive: true });
const mac = platform() === 'darwin';
const recus = nomNavigateur === 'safari' ? join(homedir(), 'Downloads') : join(tmpdir(), `recus-${nomNavigateur}-${process.pid}`);
mkdirSync(recus, { recursive: true });
const SECRET = 'phrase de test';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const vrai = (x, message) => {
  if (!x) throw new Error(message);
};

/* ---------- Pilotage du navigateur (protocole WebDriver, sans dépendance) ---------- */

const PORT = 4400 + (process.pid % 500);
const exe = platform() === 'win32' ? '.exe' : '';
const pilote = (variable, nom) => (process.env[variable] ? join(process.env[variable], nom + exe) : nom);
const PILOTES = {
  chrome: [pilote('CHROMEWEBDRIVER', 'chromedriver'), [`--port=${PORT}`], {
    browserName: 'chrome',
    'goog:chromeOptions': { args: ['--headless=new', '--window-size=1366,900'], prefs: { 'download.default_directory': recus } },
  }],
  edge: [pilote('EDGEWEBDRIVER', 'msedgedriver'), [`--port=${PORT}`], {
    browserName: 'MicrosoftEdge',
    'ms:edgeOptions': { args: ['--headless=new', '--window-size=1366,900'], prefs: { 'download.default_directory': recus } },
  }],
  firefox: [pilote('GECKOWEBDRIVER', 'geckodriver'), ['--port', String(PORT)], {
    browserName: 'firefox',
    'moz:firefoxOptions': { args: ['-headless'], prefs: { 'browser.download.folderList': 2, 'browser.download.dir': recus } },
  }],
  safari: ['safaridriver', ['-p', String(PORT)], { browserName: 'safari' }],
};
const [programme, options, capacites] = PILOTES[nomNavigateur];
const processus = spawn(programme, options, { stdio: 'ignore' });
processus.on('error', (e) => console.error(`Pilote introuvable : ${e.message}`));

const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
let session = '';
async function wd(methode, chemin, corps) {
  const reponse = await fetch(`http://localhost:${PORT}${session}${chemin}`, {
    method: methode,
    ...(methode === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps ?? {}) } : {}),
    signal: AbortSignal.timeout(60_000),
  });
  const { value } = await reponse.json();
  if (value?.error) throw new Error(`${value.error} : ${String(value.message).slice(0, 200)}`);
  return value;
}
const exec = (f, ...args) => wd('POST', '/execute/sync', { script: `return (${f}).apply(null, arguments);`, args });
const execA = async (f, ...args) => {
  const v = await wd('POST', '/execute/async', {
    script: `const a = [...arguments]; const fin = a.pop(); (${f}).apply(null, a).then((v) => fin({ v }), (e) => fin({ e: String(e) }));`,
    args,
  });
  if (v?.e) throw new Error(v.e);
  return v?.v;
};
async function attendre(condition, quoi, ms = 15_000) {
  const fin = Date.now() + ms;
  for (;;) {
    const v = await condition();
    if (v) return v;
    if (Date.now() > fin) throw new Error(`rien après ${ms / 1000} s : ${quoi}`);
    await pause(150);
  }
}
/** Bouton ou lien visible, par son nom exact ou par le début de son nom. Une boîte ouverte passe d'abord. */
const bouton = (nom, debut = false) =>
  attendre(
    () =>
      exec(
        function (nom, debut) {
          const boite = [...document.querySelectorAll('dialog[open]')].pop();
          const net = (t) => (t || '').replace(/\s+/g, ' ').trim();
          return (
            [...(boite || document).querySelectorAll('button, a')].find((b) => {
              const n = net(b.getAttribute('aria-label') || b.innerText);
              return !b.disabled && b.getClientRects().length > 0 && (debut ? n.startsWith(nom) : n === nom);
            }) || null
          );
        },
        nom,
        debut,
      ),
    `bouton « ${nom} »`,
  );
const element = (css) => attendre(() => exec((css) => [...document.querySelectorAll(css)].pop() || null, css), css);
const champ = (nom) =>
  attendre(
    () =>
      exec((nom) => {
        const libelle = [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === nom);
        return (libelle && libelle.control) || [...document.querySelectorAll('input, textarea, select')].find((c) => c.getAttribute('aria-label') === nom) || null;
      }, nom),
    `champ « ${nom} »`,
  );
const cliquer = async (cible) => wd('POST', `/element/${(await cible)[ELEMENT]}/click`);
const ecrire = async (cible, text) => wd('POST', `/element/${(await cible)[ELEMENT]}/value`, { text });
const texte = (t, ms) => attendre(() => exec((t) => document.body.innerText.includes(t), t), `texte « ${t} »`, ms);
const T = { maj: '\uE008', ctrl: '\uE009', cmd: '\uE03D', retour: '\uE003', echap: '\uE00C' };
const COMMANDE = mac ? T.cmd : T.ctrl;
const touches = async (...liste) => {
  await wd('POST', '/actions', {
    actions: [{ type: 'key', id: 'clavier', actions: [...liste.map((value) => ({ type: 'keyDown', value })), ...[...liste].reverse().map((value) => ({ type: 'keyUp', value }))] }],
  });
  await pause(200);
};
const glisser = (x1, y1, x2, y2) => {
  const pas = Array.from({ length: 8 }, (_, i) => ({ type: 'pointerMove', duration: 40, x: Math.round(x1 + ((x2 - x1) * (i + 1)) / 8), y: Math.round(y1 + ((y2 - y1) * (i + 1)) / 8) }));
  return wd('POST', '/actions', {
    actions: [{ type: 'pointer', id: 'souris', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x: Math.round(x1), y: Math.round(y1) }, { type: 'pointerDown', button: 0 }, ...pas, { type: 'pointerUp', button: 0 }] }],
  });
};
const aller = async (adresse) => {
  await exec((a) => void (location.hash = a), adresse);
  await pause(600);
};
const recharger = async () => {
  await wd('POST', '/refresh');
  await pause(1200);
};
const quitterCase = () => exec(() => void (document.activeElement && document.activeElement.blur()));

/* ---------- Outils propres au site ---------- */

const lireTout = (magasin) =>
  execA(
    async (magasin) => {
      const base = await new Promise((r) => (indexedDB.open('komptpas').onsuccess = (e) => r(e.target.result)));
      const v = await new Promise((r) => (base.transaction(magasin).objectStore(magasin).getAll().onsuccess = (e) => r(e.target.result)));
      base.close();
      return v.map((x) => ({ id: x.id, profilId: x.profilId, nom: x.nom }));
    },
    magasin,
  );
/** Empreinte de toutes les données d'un profil, contenu des PDF compris. */
const empreinte = (nom) =>
  execA(async (nom) => {
    const base = await new Promise((r) => (indexedDB.open('komptpas').onsuccess = (e) => r(e.target.result)));
    const tout = (m) => new Promise((r) => (base.transaction(m).objectStore(m).getAll().onsuccess = (e) => r(e.target.result)));
    const profil = (await tout('profils')).find((x) => x.nom === nom);
    const sha = async (o) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', o))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
    const resultat = {};
    for (const m of [...base.objectStoreNames].filter((x) => x !== 'profils')) {
      const lignes = [];
      for (const x of (await tout(m)).filter((x) => x.profilId === profil.id && !(m === 'parametres' && ['sauvegarde', 'activite'].includes(x.id)))) {
        delete x.profilId;
        if (x.contenu instanceof Blob) x.contenu = `${x.contenu.size}:${await sha(await x.contenu.arrayBuffer())}`;
        lignes.push(JSON.stringify(x));
      }
      if (lignes.length) resultat[m] = `${lignes.length} ${await sha(new TextEncoder().encode(lignes.sort().join()))}`;
    }
    base.close();
    return JSON.stringify(resultat);
  }, nom);
const nbElements = () => exec(() => document.querySelectorAll('.element').length);
/** Un PDF de plusieurs pages, écrit ici : aucun document de cours n'est utilisé. */
function pdfInvente(pages) {
  const objets = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let i = 0; i < pages; i++) {
    const contenu = `BT /F1 28 Tf 72 700 Td (Document invente, page ${i + 1}) Tj 0 -60 Td (Debit et credit, actif et passif) Tj ET`;
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`);
  }
  let sortie = '%PDF-1.4\n';
  const places = objets.map((o, i) => {
    const place = sortie.length;
    sortie += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return place;
  });
  const table = sortie.length;
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
  return sortie;
}
async function sauvegarder(nomFichier) {
  await aller('#/parametres');
  await cliquer(bouton('Créer une sauvegarde'));
  await element('dialog[open] input[type=password]');
  const champs = await exec(() => [...document.querySelectorAll('dialog[open] input[type=password]')]);
  for (const c of champs) await ecrire(c, SECRET);
  const avant = Date.now() - 2000;
  await cliquer(bouton('Créer la sauvegarde'));
  const fichier = await attendre(() => readdirSync(recus).map((f) => join(recus, f)).find((f) => f.endsWith('.komptpas') && statSync(f).mtimeMs > avant && statSync(f).size > 0), 'fichier de sauvegarde téléchargé', 30_000);
  await pause(800);
  copyFileSync(fichier, join(dossier, nomFichier));
  await cliquer(bouton('Terminer'));
  return `${Math.round(statSync(fichier).size / 1024)} ko`;
}
async function restaurer(fichier, nouveauNom) {
  await ecrire(element('dialog[open] input[type=file]'), fichier);
  const secret = await champ('Mot de passe de la sauvegarde');
  await ecrire(secret, 'mauvais mot');
  await cliquer(bouton('Ouvrir la sauvegarde'));
  await texte('Le mot de passe est incorrect ou le fichier a été modifié');
  await wd('POST', `/element/${secret[ELEMENT]}/clear`);
  await ecrire(champ('Mot de passe de la sauvegarde'), SECRET);
  await cliquer(bouton('Ouvrir la sauvegarde'));
  const nom = await champ('Nom du profil restauré');
  if (nouveauNom) {
    await wd('POST', `/element/${nom[ELEMENT]}/clear`);
    await ecrire(nom, nouveauNom);
  }
  await cliquer(bouton('Restaurer dans un nouveau profil'));
  await attendre(() => exec(() => !document.querySelector('dialog[open]')), 'fin de la restauration', 30_000);
  await pause(800);
}

/* ---------- Essais ---------- */

const lignes = [];
let echecs = 0;
const etape = async (nom, action) => {
  try {
    const detail = await action();
    lignes.push(`OK ${nom}${detail ? ` : ${detail}` : ''}`);
  } catch (e) {
    echecs++;
    const page = await exec(() => `${location.hash} | ${document.body.innerText.replace(/\s+/g, ' ').slice(0, 260)}`).catch(() => '?');
    lignes.push(`ÉCHEC ${nom} : ${e.message.slice(0, 260)} | ${page}`);
    // Une boîte restée ouverte ne doit pas faire échouer la suite.
    await touches(T.echap).catch(() => {});
  }
  console.log(lignes.at(-1));
};

async function creer() {
  await etape('profil et note', async () => {
    await ecrire(champ("Comment t'appelles-tu ?"), 'Essai');
    await cliquer(bouton('Créer mon profil'));
    await element('nav');
    await aller('#/notes');
    await cliquer(bouton('Nouvelle note', true));
    await ecrire(element('textarea'), "Écrit sous Windows : 1 234,56 €, l'été");
    await pause(1500);
  });
  await etape('PDF importé', async () => {
    const pdf = join(tmpdir(), 'document-invente.pdf');
    writeFileSync(pdf, pdfInvente(40), 'latin1');
    await aller('#/cours/documents');
    await cliquer(bouton('Importer un PDF'));
    await ecrire(element('input[type=file]'), pdf);
    await attendre(async () => {
      if ((await lireTout('fichiers')).length > 0) return true;
      const suite = await exec(() => [...document.querySelectorAll('dialog[open] button')].find((b) => !b.disabled && /^(Importer|Ajouter|Enregistrer)/.test(b.innerText)) || null);
      if (suite) await cliquer(suite).catch(() => {});
      return false;
    }, 'PDF enregistré', 30_000);
  });
  await etape('feuille du bureau', async () => {
    await aller('#/notes');
    await cliquer(bouton('Nouvelles feuilles libres'));
    await element('.feuille-cadre');
    await pause(600);
    await touches('t');
    await ecrire(champ('Nom du compte'), 'Banque');
    await quitterCase();
    await cliquer(bouton('Stylo', true));
    const { x, y } = await exec(() => {
      const c = [...document.querySelectorAll('.feuille-cadre')][0].getBoundingClientRect();
      return { x: c.x, y: c.y };
    });
    await glisser(x + 120, y + 330, x + 300, y + 300);
    await attendre(() => exec(() => document.querySelectorAll('.dessins path').length === 1), 'tracé');
    await pause(1500);
  });
  await etape('examen et correction', async () => {
    await aller('#/examens/fiche/examen-synthese-2');
    await cliquer(bouton("Commencer l'examen"));
    await element('[role=timer]');
    await pause(500);
    await cliquer(bouton("Terminer l'examen"));
    await element('dialog[open]');
    await cliquer(bouton("Terminer l'examen"));
    await texte('/20');
  });
  await etape('sauvegarde chiffrée', async () => {
    const detail = await sauvegarder('windows.komptpas');
    writeFileSync(join(dossier, 'windows.empreinte.txt'), await empreinte('Essai'));
    return detail;
  });
}

async function reprendre() {
  const source = ['windows', 'mac'].map((n) => join(dossier, `${n}.komptpas`)).find((f) => existsSync(f));
  await etape("sauvegarde d'un autre ordinateur, mauvais puis bon mot de passe", async () => {
    await cliquer(bouton("J'ai déjà une sauvegarde", true));
    await restaurer(source);
    const attendue = readFileSync(source.replace('.komptpas', '.empreinte.txt'), 'utf8');
    const lue = await empreinte('Essai');
    vrai(lue === attendue, `données différentes : ${lue} au lieu de ${attendue}`);
    return `identique, ${Object.entries(JSON.parse(lue)).map(([m, v]) => `${v.split(' ')[0]} ${m}`).join(', ')}`;
  });
  await etape('tout est encore là après rechargement', async () => {
    await recharger();
    vrai((await empreinte('Essai')) === readFileSync(source.replace('.komptpas', '.empreinte.txt'), 'utf8'), 'données perdues');
  });
  await etape('note, correction et PDF repris', async () => {
    await aller('#/notes');
    await texte('Écrit sous Windows');
    const [tentative] = await lireTout('tentatives');
    await aller(`#/exercices/correction/${tentative.id}`);
    await texte('/20');
    const [document_] = await lireTout('documents');
    await aller(`#/cours/documents/${document_.id}`);
    const encre = () =>
      exec(() => {
        const c = document.querySelector('canvas');
        if (!c || !c.width) return 0;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] < 128) n++;
        return n;
      });
    const n = await attendre(async () => ((await encre()) > 300 ? encre() : 0), 'page du PDF dessinée');
    await cliquer(bouton('Page suivante', true));
    return `${n} points dessinés`;
  });
  await etape('feuille reprise', async () => {
    const travaux = await lireTout('travaux');
    const notes = await lireTout('notes');
    const libre = travaux.find((t) => notes.some((n) => n.id === t.id));
    await aller(`#/bureau/libre/${libre.id}`);
    await element('.feuille-cadre');
    vrai((await exec((c) => c.value, await champ('Nom du compte'))) === 'Banque', 'compte absent');
    vrai((await exec(() => document.querySelectorAll('.dessins path').length)) === 1, 'tracé absent');
  });
  await etape(`raccourcis avec ${mac ? 'Cmd' : 'Ctrl'}`, async () => {
    await pause(500);
    await quitterCase();
    const depart = await nbElements();
    await touches('t');
    await quitterCase();
    vrai((await nbElements()) === depart + 1, 'touche T');
    await touches(COMMANDE, 'a');
    await touches(COMMANDE, 'c');
    await touches(COMMANDE, 'v');
    const copies = await nbElements();
    vrai(copies > depart + 1, 'copier-coller');
    await touches(COMMANDE, 'z');
    vrai((await nbElements()) === depart + 1, 'annuler');
    await touches(COMMANDE, T.maj, 'z');
    vrai((await nbElements()) === copies, 'rétablir');
    await touches(COMMANDE, 'z');
    await touches(COMMANDE, 'z');
    vrai((await nbElements()) === depart, 'annuler deux fois');
    await touches(T.echap);
    await touches(T.echap);
  });
  await etape(`calculatrice avec ${mac ? 'Cmd' : 'Ctrl'} + K`, async () => {
    await cliquer(champ('Nom du compte'));
    await touches(COMMANDE, 'k');
    await ecrire(champ('Calcul'), '1 000');
    await cliquer(bouton('Ajouter la TVA'));
    vrai((await exec((c) => c.value, await champ('Calcul'))) === '1 210', 'TVA');
    await touches(COMMANDE, 'k');
    await quitterCase();
  });
  await etape('stylo', async () => {
    await cliquer(bouton('Stylo', true));
    const { x, y } = await exec(() => {
      const c = [...document.querySelectorAll('.feuille-cadre')][0].getBoundingClientRect();
      return { x: Math.max(c.x, 0), y: Math.max(c.y, 60) };
    });
    await glisser(x + 120, y + 400, x + 320, y + 430);
    await attendre(() => exec(() => document.querySelectorAll('.dessins path').length === 2), 'second tracé');
    await pause(1500);
  });
  await etape('impression en PDF', async () => {
    // Le site demande une page A4 sans marge : le navigateur le fait seul, mais pas son pilote.
    const pdf = Buffer.from(await wd('POST', '/print', { page: { width: 21, height: 29.7 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } }), 'base64');
    vrai(pdf.subarray(0, 5).toString() === '%PDF-', "ce n'est pas un PDF");
    writeFileSync(join(dossier, `impression-${platform()}-${nomNavigateur}.pdf`), pdf);
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
    vrai(pages <= 1, `${pages} pages pour une seule feuille`);
    return `${Math.round(pdf.length / 1024)} ko, ${pages || 'nombre inconnu de'} page`;
  });
  await etape('nouvelle sauvegarde, puis restauration à côté', async () => {
    const nom = mac ? `mac-${nomNavigateur}` : 'retour';
    const detail = await sauvegarder(`${nom}.komptpas`);
    const avant = await empreinte('Essai');
    writeFileSync(join(dossier, `${nom}.empreinte.txt`), avant);
    await cliquer(bouton('Restaurer une sauvegarde'));
    await restaurer(join(dossier, `${nom}.komptpas`), 'Copie');
    vrai((await empreinte('Copie')) === avant, 'données différentes');
    return detail;
  });
}

let version = '';
try {
  await attendre(() => fetch(`http://localhost:${PORT}/status`).then((r) => r.ok, () => false), 'pilote du navigateur', 20_000);
  const ouverte = await wd('POST', '/session', { capabilities: { alwaysMatch: capacites } });
  session = `/session/${ouverte.sessionId}`;
  version = `${ouverte.capabilities.browserName} ${ouverte.capabilities.browserVersion}`;
  await wd('POST', '/timeouts', { script: 50_000, pageLoad: 50_000 });
  await wd('POST', '/window/rect', { width: 1366, height: 900 }).catch(() => {});
  await wd('POST', '/url', { url: SITE });
  await pause(1500);
  await exec(() => {
    window.__erreurs = [];
    addEventListener('error', (e) => window.__erreurs.push(e.message));
    addEventListener('unhandledrejection', (e) => window.__erreurs.push(String(e.reason)));
  });
  await (mode === 'creer' ? creer() : reprendre());
  const erreurs = await exec(() => window.__erreurs ?? []);
  if (erreurs.length) lignes.push(`Erreurs de la page : ${erreurs.join(' / ').slice(0, 300)}`);
} catch (e) {
  echecs++;
  lignes.push(`ÉCHEC avant les essais : ${e.message.slice(0, 400)}`);
}
// Résumé visible sur la page de l'exécution, sans ouvrir les journaux.
const resume = [`${platform()} | ${version || nomNavigateur} | ${mode}`, ...lignes].join('\n');
console.log(`::${echecs ? 'error' : 'notice'} title=${nomNavigateur} ${mode}::${resume.replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A')}`);
if (session) await wd('DELETE', '').catch(() => {});
processus.kill();
process.exit(echecs ? 1 : 0);
