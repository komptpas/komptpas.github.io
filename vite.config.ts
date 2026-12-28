import { existsSync, readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// Interdit au site publié de contacter un autre serveur ou d'exécuter un script étranger.
const POLITIQUE_SECURITE = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Polices et tables de caractères de pdf.js, servies par le site lui-même et chargées seulement si un PDF en a besoin.
const PDFJS = new URL('./node_modules/pdfjs-dist/', import.meta.url);
const RESSOURCES_PDFJS = ['cmaps', 'standard_fonts', 'wasm'].flatMap((dossier) =>
  readdirSync(new URL(`${dossier}/`, PDFJS))
    .filter((nom) => dossier !== 'wasm' || /_nowasm_fallback\.js$|^LICENSE.*(JBIG2|OPENJPEG)$/.test(nom))
    .map((nom) => `${dossier}/${nom}`),
);

// Licences des composants livrés avec le site : elles doivent l'accompagner.
const LIVRES = ['react', 'react-dom', 'scheduler', 'react-router', 'pdfjs-dist', '@fontsource-variable/inter', '@fontsource-variable/playfair-display'];
const licences = () =>
  LIVRES.map((nom) => {
    const dossier = new URL(`./node_modules/${nom}/`, import.meta.url);
    const fichier = readdirSync(dossier).find((f) => /^LICENSE/i.test(f))!;
    return `${nom}\n${'='.repeat(nom.length)}\n\n${readFileSync(new URL(fichier, dossier), 'utf8').trim()}\n`;
  }).join('\n\n');

export default defineConfig({
  // Chemins relatifs : le site fonctionne à la racine d'un domaine comme dans un sous-dossier.
  base: './',
  define: { __VERSION_APPLICATION__: JSON.stringify(version) },
  plugins: [
    react(),
    {
      name: 'ressources-pdfjs',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licences() });
        for (const chemin of RESSOURCES_PDFJS) {
          this.emitFile({ type: 'asset', fileName: `pdfjs/${chemin}`, source: readFileSync(new URL(chemin, PDFJS)) });
        }
      },
      configureServer(serveur) {
        serveur.middlewares.use('/pdfjs', (demande, reponse, suite) => {
          const chemin = (demande.url ?? '').split('?')[0]!.slice(1);
          if (!RESSOURCES_PDFJS.includes(chemin) || !existsSync(new URL(chemin, PDFJS))) return suite();
          if (chemin.endsWith('.js')) reponse.setHeader('Content-Type', 'text/javascript');
          reponse.end(readFileSync(new URL(chemin, PDFJS)));
        });
      },
    },
    {
      name: 'politique-securite',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITIQUE_SECURITE },
          injectTo: 'head-prepend',
        },
      ],
    },
  ],
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 20000 },
});
