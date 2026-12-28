# KOMPT'PAS

Site pédagogique de comptabilité belge (B1 et B2). Site statique : React, TypeScript, Vite et IndexedDB.

- [Avancement](docs/AVANCEMENT.md) : ce qui est fait, testé et restant.
- [Décisions](docs/DECISIONS.md) : choix validés et choix techniques.
- [Publication](docs/PUBLICATION.md) : essais obligatoires et mise en ligne.

## Commandes

Node.js 26 ou plus récent est nécessaire.

| Commande | Effet |
|---|---|
| `npm install` | Installe les composants |
| `npm run dev` | Lance le site en développement |
| `npm test` | Lance les tests automatiques |
| `npm run build` | Vérifie les types et construit le site dans `dist/` |
| `npm run preview` | Affiche le site construit |
| `node scripts/preparer-examens.mjs` | Prépare à nouveau les examens publiés (tirages fixes) |
| `node scripts/verifier-publication.mjs` | Refuse la publication si un contenu privé est présent |

## Organisation

| Dossier | Rôle |
|---|---|
| `src/donnees` | IndexedDB : schéma, profils, lecture et écriture |
| `src/metier` | Règles comptables, exercices, génération, bureau, correction, erreurs et progression, sans dépendre de l'interface |
| `src/contenu` | Format des cours : types, validation, assemblage |
| `src/contenus` | Contenus publiés : PCMN et chapitres originaux |
| `src/documents` | Lecture des PDF et découpage proposé |
| `src/sauvegarde` | Format `.komptpas`, chiffrement, export et restauration |
| `src/coordination` | Session, enregistrement automatique, verrous entre onglets |
| `src/interface` | Pages, bureau numérique, composants et styles |
| `tests` | Tests automatiques |

L'interface passe par la coordination ; les autres dossiers ne dépendent jamais de l'interface.

**Ne jamais placer dans ce dossier** un syllabus, un corrigé, un fichier privé ou une sauvegarde : il est destiné à devenir public.
