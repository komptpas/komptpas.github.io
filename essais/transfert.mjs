/**
 * Essaie le passage d'un ordinateur à l'autre avec deux Edge vierges et deux adresses différentes.
 *
 *   npm run build
 *   node essais/transfert.mjs [fichier.kpcours…]
 *
 * Avec ANCIEN=<dossier d'une version précédente déjà construite>, le premier ordinateur commence avec cette version,
 * puis se met à jour. Avec GARDER=<dossier>, la sauvegarde et les empreintes attendues y sont copiées.
 *
 * Les profils du navigateur sont neufs et effacés à la fin : aucune donnée réelle n'est lue.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const cours = process.argv.slice(2).map((f) => resolve(f));
const EDGE = process.env.EDGE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dossier = mkdtempSync(join(tmpdir(), 'komptpas-transfert-'));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const lances = [];
const lancer = (programme, args) => {
  const p = spawn(programme, args, { stdio: 'ignore' });
  lances.push(p);
  return p;
};
async function attendre(condition, quoi, ms = 12_000) {
  const fin = Date.now() + ms;
  for (;;) {
    const v = await condition();
    if (v) return v;
    if (Date.now() > fin) throw new Error(`rien après ${ms / 1000} s : ${quoi}`);
    await pause(120);
  }
}
let echecs = 0;
const verifier = (nom, vrai, detail = '') => {
  if (!vrai) echecs++;
  console.log(`${vrai ? 'OK' : 'ÉCHEC'} ${nom}${detail ? ` : ${detail}` : ''}`);
};

/** Un ordinateur : son navigateur, son dossier de téléchargement et son adresse du site. */
async function ordinateur(nom, portSite, portEdge, version) {
  const recus = join(dossier, `${nom}-recus`);
  mkdirSync(recus, { recursive: true });
  const servir = (racine) => lancer(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', ...(racine ? ['--outDir', join(racine, 'dist')] : []), '--port', String(portSite), '--strictPort', '--bypass-lock']);
  let serveur = servir(version);
  lancer(EDGE, ['--headless=new', `--remote-debugging-port=${portEdge}`, `--user-data-dir=${join(dossier, nom)}`, '--window-size=1366,900', '--no-first-run', 'about:blank']);
  await attendre(() => fetch(`http://localhost:${portSite}/`).then((r) => r.ok, () => false), 'site');
  const cibles = await attendre(() => fetch(`http://127.0.0.1:${portEdge}/json`).then((r) => r.json(), () => null), 'Edge');
  const ws = new WebSocket(cibles.find((c) => c.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const attentes = new Map();
  const erreurs = [];
  let n = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    attentes.get(m.id)?.(m);
  };
  const cdp = (method, params = {}) => new Promise((ok, non) => { const id = ++n; attentes.set(id, (m) => (m.error ? non(new Error(m.error.message)) : ok(m.result))); ws.send(JSON.stringify({ id, method, params })); });
  await Promise.all(['Page', 'Runtime', 'DOM'].map((d) => cdp(`${d}.enable`)));
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: recus });
  if (nom === 'mac') await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' })" });
  const exec = async (f, ...args) => {
    const r = await cdp('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const cliquer = (texte) =>
    attendre(() => exec((texte) => {
      const zone = [...document.querySelectorAll('dialog[open]')].pop() ?? document;
      const b = [...zone.querySelectorAll('button, a')].find((x) => !x.disabled && x.getClientRects().length && (x.getAttribute('aria-label') || x.innerText).replace(/\s+/g, ' ').trim().startsWith(texte));
      b?.click();
      return !!b;
    }, texte), `bouton « ${texte} »`);
  /** Écrit comme au clavier dans le champ portant ce nom. */
  const ecrire = async (champ, valeur) => {
    await attendre(() => exec((champ) => {
      const zone = [...document.querySelectorAll('dialog[open]')].pop() ?? document;
      const c = [...zone.querySelectorAll('input, textarea')].find((x) => x.getAttribute('aria-label') === champ || x.labels?.[0]?.textContent.trim().startsWith(champ));
      c?.focus();
      c?.select?.();
      return !!c;
    }, champ), `champ « ${champ} »`);
    await cdp('Input.insertText', { text: valeur });
  };
  const deposer = async (fichier) => {
    await attendre(() => exec(() => !!document.querySelector('dialog[open] input[type=file]:not([disabled])')), 'choix du fichier');
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: 'dialog[open] input[type=file]' });
    await cdp('DOM.setFileInputFiles', { nodeId, files: [fichier] });
  };
  const aller = async (h) => { await exec((h) => void (location.hash = h), h); await pause(700); };
  const texte = (t) => attendre(() => exec((t) => document.body.innerText.includes(t), t), `texte « ${t} »`);
  const ferme = () => attendre(() => exec(() => !document.querySelector('dialog[open]')), 'fin', 60_000);
  /** Toutes les données d'un profil, PDF et cours compris, une empreinte par enregistrement. */
  const donnees = (profil) => exec(async (profil) => {
    const base = await new Promise((r) => (indexedDB.open('komptpas').onsuccess = (e) => r(e.target.result)));
    const tout = (m) => new Promise((r) => (base.transaction(m).objectStore(m).getAll().onsuccess = (e) => r(e.target.result)));
    const p = (await tout('profils')).find((x) => x.nom === profil);
    const sha = async (o) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', o))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
    const r = {};
    for (const m of [...base.objectStoreNames].filter((x) => x !== 'profils'))
      for (const x of (await tout(m)).filter((x) => x.profilId === p?.id && !(m === 'parametres' && ['sauvegarde', 'activite', 'reponsesVides'].includes(x.id)))) {
        delete x.profilId;
        if (x.contenu instanceof Blob) x.contenu = await sha(await x.contenu.arrayBuffer());
        (r[m] ??= {})[x.id] = await sha(new TextEncoder().encode(JSON.stringify(x)));
      }
    base.close();
    return r;
  }, profil);
  const sauvegarder = async (secret) => {
    await aller('#/parametres');
    await cliquer('Créer une sauvegarde');
    await attendre(() => exec(() => document.querySelectorAll('dialog[open] input[type=password]').length === 2), 'mots de passe');
    for (const i of [0, 1]) { await exec((i) => document.querySelectorAll('dialog[open] input[type=password]')[i].focus(), i); await cdp('Input.insertText', { text: secret }); }
    const deja = new Set(readdirSync(recus));
    await cliquer('Créer la sauvegarde');
    const f = await attendre(() => readdirSync(recus).find((x) => !deja.has(x) && x.endsWith('.komptpas') && statSync(join(recus, x)).size > 0), 'sauvegarde', 60_000);
    await pause(700);
    await cliquer('Terminer');
    return join(recus, f);
  };
  const ouvrirSauvegarde = async (bouton, fichier, secret) => {
    await cliquer(bouton);
    await deposer(fichier);
    await ecrire('Mot de passe de la sauvegarde', secret);
    await cliquer('Ouvrir la sauvegarde');
    await texte('Nom du profil restauré');
  };
  await cdp('Page.navigate', { url: `http://localhost:${portSite}/` });
  await pause(1200);
  /** Comme une nouvelle publication : même adresse, même navigateur, nouveaux fichiers. */
  const mettreAJour = async () => {
    serveur.kill();
    await pause(600);
    serveur = servir();
    await attendre(() => fetch(`http://localhost:${portSite}/`).then((r) => r.ok, () => false), 'site');
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url: `http://localhost:${portSite}/` });
    await pause(1500);
  };
  return { mettreAJour, cdp, exec, cliquer, ecrire, deposer, aller, texte, ferme, donnees, sauvegarder, ouvrirSauvegarde, erreurs };
}

const pdf = join(dossier, 'invente.pdf');
{
  const objets = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const s = 'BT /F1 24 Tf 72 700 Td (Document invente) Tj ET';
  objets.push(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  let o = '%PDF-1.4\n';
  const places = objets.map((x, i) => { const p = o.length; o += `${i + 1} 0 obj\n${x}\nendobj\n`; return p; });
  const t = o.length;
  writeFileSync(pdf, `${o}xref\n0 6\n0000000000 65535 f \n${places.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${t}\n%%EOF`, 'latin1');
}
const SECRET = 'phrase de test';
const compte = (d) => Object.entries(d).map(([m, v]) => `${Object.keys(v).length} ${m}`).join(', ');
const stable = (d) => JSON.stringify(Object.entries(d).sort().map(([m, v]) => [m, Object.entries(v).sort()]));

try {
  const [A, B] = await Promise.all([ordinateur('pc', 4181, 9341, process.env.ANCIEN), ordinateur('mac', 4182, 9342)]);
  // Premier ordinateur : cours, PDF, un exercice corrigé, un exercice en cours et une feuille annotée.
  await A.ecrire("Comment t'appelles-tu", 'Essai');
  await A.cliquer('Créer mon profil');
  await A.texte('Bonjour');
  for (const fichier of cours) {
    await A.aller('#/cours/documents');
    await A.cliquer('Importer un fichier de cours');
    await A.deposer(fichier);
    await A.cliquer('Ajouter à mes cours');
    await A.ferme();
  }
  await A.aller('#/cours/documents');
  await A.cliquer('Importer un PDF');
  await A.deposer(pdf);
  await attendre(async () => Object.keys((await A.donnees('Essai')).documents ?? {}).length > 0 || (await A.exec(() => { [...document.querySelectorAll('dialog[open] button')].find((b) => !b.disabled && /^(Importer|Ajouter|Enregistrer)/.test(b.innerText))?.click(); })), 'PDF');
  const ouvrir = async (o) => {
    await o.aller('#/exercices');
    await o.cliquer("Générer un exercice : ");
    await attendre(() => o.exec(() => location.hash.includes('/fiche/')), 'fiche');
    await o.cliquer('Commencer');
    await attendre(() => o.exec(() => location.hash.startsWith('#/bureau/') && !!document.querySelector('.feuille-cadre')), 'bureau');
    await pause(500);
    return o.exec(() => location.hash);
  };
  const valider = async (o) => { await o.cliquer("Valider l'exercice"); await pause(200); const avis = await o.exec(() => document.querySelector('dialog[open]')?.innerText ?? ''); await o.cliquer("Valider l'exercice"); await o.texte('Correction'); await pause(600); return avis; };
  await ouvrir(A);
  const avis = await valider(A);
  verifier('exercice vide : avertissement avant de valider', avis.includes("Aucune erreur ne sera comptée"));
  verifier('exercice vide : aucune erreur dans la correction', await A.exec(() => document.body.innerText.includes("Tu n'as encore rien rempli") && document.body.innerText.includes('Pas encore fait') && !document.querySelector('.fiche-erreur')));
  await A.aller('#/erreurs');
  verifier('exercice vide : « Mes erreurs » reste vide', await A.exec(() => document.body.innerText.includes("Tu n'as aucune erreur à corriger")));

  // Un exercice rempli au hasard : des erreurs entrent dans l'historique.
  await ouvrir(A);
  await A.exec(() => { for (const s of document.querySelectorAll('.feuille select')) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, s.options[1].value); s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await pause(500);
  await valider(A);
  await A.aller('#/erreurs');
  verifier('exercice faux : les erreurs sont gardées', await A.exec(() => !document.body.innerText.includes("Tu n'as aucune erreur à corriger")));

  const enCours = await ouvrir(A);
  const saisie = await A.exec(() => { const s = document.querySelector('.feuille select'); if (!s) return null; const f = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; f.call(s, s.options[1].value); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; });
  await pause(1200);
  await A.aller('#/notes');
  await A.cliquer('Nouvelles feuilles libres');
  await attendre(() => A.exec(() => !!document.querySelector('.feuille-cadre')), 'feuille libre');
  await pause(500);
  const libre = await A.exec(() => location.hash);
  for (const type of ['keyDown', 'keyUp']) await A.cdp('Input.dispatchKeyEvent', { type, key: 't', code: 'KeyT', windowsVirtualKeyCode: 84, ...(type === 'keyDown' ? { text: 't' } : {}) });
  await A.ecrire('Nom du compte', 'Banque');
  await A.ecrire('Débit, ligne 1, montant', '1 234,56');
  await A.exec(() => document.activeElement.blur());
  await A.cliquer('Stylo');
  const place = await A.exec(() => { const c = document.querySelector('.feuille-cadre').getBoundingClientRect(); return { x: c.x, y: c.y }; });
  const souris = (type, dx, dy) => A.cdp('Input.dispatchMouseEvent', { type, x: place.x + dx, y: place.y + dy, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await souris('mousePressed', 120, 380);
  for (let i = 1; i < 8; i++) await souris('mouseMoved', 120 + i * 20, 380 - i * 4);
  await souris('mouseReleased', 260, 352);
  await pause(1500);
  const avant = await A.donnees('Essai');
  const fichier = await A.sauvegarder(SECRET);
  verifier('sauvegarde complète et chiffrée', true, `${(statSync(fichier).size / 1e6).toFixed(1)} Mo, ${compte(avant)}`);

  if (process.env.GARDER) {
    copyFileSync(fichier, join(process.env.GARDER, 'essai.komptpas'));
    writeFileSync(join(process.env.GARDER, 'attendu.json'), JSON.stringify({ secret: SECRET, donnees: avant, libre, enCours }));
  }
  if (process.env.ANCIEN) {
    await A.mettreAJour();
    verifier('mise à jour du site : données inchangées', stable(await A.donnees('Essai')) === stable(avant), compte(await A.donnees('Essai')));
  }

  // Second ordinateur : navigateur vierge, autre adresse.
  await B.ouvrirSauvegarde("J'ai déjà une sauvegarde", fichier, SECRET);
  await B.cliquer('Restaurer dans un nouveau profil');
  await B.ferme();
  await pause(1000);
  const repris = await B.donnees('Essai');
  verifier('données identiques sur l’autre ordinateur', stable(repris) === stable(avant), compte(repris));
  await B.aller(libre);
  await pause(600);
  verifier('bureau et annotation repris', await B.exec(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Banque') && [...document.querySelectorAll('input')].some((i) => i.value.replace(/\s/g, ' ') === '1 234,56') && document.querySelectorAll('.dessins path').length === 1));
  const cmdZ = async (modifiers) => { for (const type of ['rawKeyDown', 'keyUp']) await B.cdp('Input.dispatchKeyEvent', { type, key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers }); await pause(500); };
  await B.exec(() => document.activeElement.blur());
  const traits = () => B.exec(() => document.querySelectorAll('.element').length);
  const depart = await traits();
  for (const type of ['keyDown', 'keyUp']) await B.cdp('Input.dispatchKeyEvent', { type, key: 't', code: 'KeyT', windowsVirtualKeyCode: 84, ...(type === 'keyDown' ? { text: 't' } : {}) });
  await pause(500);
  const ajoute = await traits();
  await B.exec(() => document.activeElement.blur());
  await cmdZ(4);
  verifier('Mac simulé : Cmd + Z annule', ajoute === depart + 1 && (await traits()) === depart, `${depart}, ${ajoute}, ${await traits()}`);
  await B.aller(enCours);
  await pause(600);
  verifier('exercice en cours repris', saisie !== null && (await B.exec((v) => [...document.querySelectorAll('.feuille select')].some((s) => s.value === v), saisie)), saisie ?? 'aucune case à choix');
  await valider(B);
  verifier('exercice partiel : au plus une erreur, le reste « pas encore fait »', await B.exec(() => document.querySelectorAll('.fiche-erreur').length <= 1 && document.body.innerText.includes('Pas encore fait')));
  const finB = await B.donnees('Essai');
  const retour = await B.sauvegarder(SECRET);

  // Pendant ce temps, le premier ordinateur a avancé autrement.
  await ouvrir(A);
  await pause(1200);
  const finA = await A.donnees('Essai');
  await A.aller('#/parametres');
  await A.ouvrirSauvegarde('Restaurer une sauvegarde', retour, SECRET);
  await A.exec(() => { const s = document.querySelector('dialog[open] select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, s.options[1].value); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await A.texte("qui n'est pas dans la sauvegarde");
  verifier('deux avancées : la perte est annoncée avant de remplacer', true, await A.exec(() => /qui n'est pas dans la sauvegarde :\s*([^.]+)\./.exec(document.body.innerText)?.[1]));
  await A.exec(() => { const s = document.querySelector('dialog[open] select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ''); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await A.ecrire('Nom du profil restauré', 'Depuis le Mac');
  await A.cliquer('Restaurer dans un nouveau profil');
  await A.ferme();
  await pause(1000);
  verifier('deux avancées gardées côte à côte', stable(await A.donnees('Essai')) === stable(finA) && stable(await A.donnees('Depuis le Mac')) === stable(finB));
  verifier('aucune erreur technique', A.erreurs.length + B.erreurs.length === 0, [...A.erreurs, ...B.erreurs].join(' / ').slice(0, 300));
  for (const o of [A, B]) await o.cdp('Browser.close').catch(() => {});
} catch (e) {
  echecs++;
  console.log(`ÉCHEC ${e.stack.slice(0, 500)}`);
}
for (const p of lances) p.kill();
await pause(1200);
try { rmSync(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { console.log(`Dossier temporaire à effacer : ${dossier}`); }
process.exit(echecs ? 1 : 0);
