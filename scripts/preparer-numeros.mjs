/** Résume les numéros du PCMN pour la correction, sans charger tout le plan : `node scripts/preparer-numeros.mjs`. */
import { readFileSync, writeFileSync } from 'node:fs';
const { comptes } = JSON.parse(readFileSync('src/contenus/pcmn.json', 'utf8'));
const numeros = comptes.map((c) => c.numero.replace(' à ', '-')).filter((n) => /^[1-9]\d+(-\d+)?$/.test(n));
writeFileSync(
  'src/metier/correction/numerosOfficiels.ts',
  `/** Numéros publiés dans le PCMN ; « 700-707 » est une plage qui porte un seul intitulé. Créé par scripts/preparer-numeros.mjs. */\nexport const NUMEROS_OFFICIELS =\n  '${numeros.join(' ')}';\n`,
);
