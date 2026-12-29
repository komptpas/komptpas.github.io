# KOMPT'PAS : à lire avant de travailler

Site pédagogique de comptabilité belge (B1/B2), en ligne sur https://komptpas.github.io/. Utilisé sur Mac et sur Windows, qui comptent autant l'un que l'autre.

## Travailler
- Le code est dans la branche `code`. La branche `main` contient seulement le site construit : ne jamais y écrire à la main.
- Tout envoi dans `code` met le site en ligne (`.github/workflows/publier.yml`) après tests et contrôle du contenu. Un travail fait dans une autre branche n'est en ligne qu'une fois fusionné dans `code`.
- Avant d'envoyer : `npm ci`, `npm test`, `npm run build`, `node scripts/verifier-publication.mjs`. Regarder aussi le résultat à l'écran, en taille ordinateur et téléphone.
- GitHub Pages reste réglé sur « Deploy from a branch », branche `main`.
- Lire `docs/AVANCEMENT.md` et `docs/DECISIONS.md` : ils disent ce qui est fait et pourquoi.

## Règles du projet
- Répondre en français simple, en tutoyant, sans jargon. Rester bref et ne pas compliquer.
- Finir chaque étape de travail par un compte rendu en texte, prêt à copier : fait, tests, problèmes, reste à faire.
- Le site tutoie partout, messages d'erreur compris. Le nom s'écrit toujours KOMPT'PAS ; on dit « site ».
- Dépôt public : jamais de syllabus, de corrigé de cours, de PDF, de sauvegarde ni de donnée personnelle. Le cours privé (`.kpcours`) reste chez l'étudiant.
- Sobriété : bordeaux, crème, ivoire, taupe foncé ; Playfair Display et Inter ; pas de dégradé ni de jeu ; contrastes accessibles ; tout au clavier ; jamais la couleur seule.
- Le bureau n'a pas de menu latéral et ne fait aucun raisonnement comptable à la place de l'étudiant.
- L'aide ne dit jamais si une réponse est juste en pratique autonome ; aucune aide en examen.
- La solution montre toujours l'exercice corrigé en entier.
- Ne jamais écraser ni perdre des données : une modification du stockage ou des sauvegardes doit relire les anciennes.
- Ne supprimer, reporter ou simplifier aucune fonctionnalité sans le signaler.

## Attendu de l'étudiant, sans bloquer
Le syllabus B2 et « Comptabilité - complété » (B1, non validé par le professeur : une source à vérifier) sont reçus. À demander au professeur : montant de la traite n° 7 et TVA du transport (7.5) en B1, exercice 5.5 B en B2, arrondi ONSS attendu, note de crédit avec TVA. Les numéros de comptes sont ceux du PCMN belge (décidé le 29 décembre 2026).
