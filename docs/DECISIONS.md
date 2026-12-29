# Décisions

## Validées avec le client

- Le site tutoie l'utilisateur partout, y compris dans les messages d'erreur.
- Les contenus issus des syllabus vont dans un fichier privé importé par chaque utilisateur, jamais dans les fichiers publiés.
- Génération d'exercices et bulle d'aide reposent sur des modèles et contenus préparés, sans IA.
- Après consultation de la solution, une erreur n'est corrigée que par la réussite d'une variante ou, à défaut, de l'exercice refait depuis zéro sans revoir la solution. La solution montre toujours l'exercice corrigé en entier (demandé le 28 décembre 2026) ; elle compte donc comme vue pour toutes les erreurs de cet exercice.
- Bureau numérique : comptes en T, fiches, journaux et bilans créés avec les outils sont corrigés. Dessins, stylet et texte libre ne le sont pas. Un élément marqué « Brouillon » est exclu.
- Menu de dix entrées. Le bureau s'ouvre depuis un exercice, un examen ou « Notes et brouillons », sans menu latéral.
- PCMN belge complet, avec source officielle et date de vérification.
- La première version contient toutes les fonctionnalités demandées ; les chapitres sont ajoutés progressivement.
- Adresse du site : `https://komptpas.github.io/`, avec un compte GitHub réservé au projet.
- Il n'existe pas de partie 8 du cahier des charges : les règles d'architecture, de tests et de publication sont celles du plan approuvé.

## Techniques

| Choix | Raison |
|---|---|
| Une base IndexedDB, un magasin par type de donnée, clé `[profilId, id]` | Les données de deux profils ne peuvent pas se mélanger, et rien n'est stocké dans un seul gros objet |
| Magasins des phases suivantes déjà créés | La sauvegarde les couvre dès maintenant |
| Écritures groupées dans une transaction | Tout est écrit, ou rien |
| « Enregistré » affiché après confirmation du navigateur | Aucune erreur silencieuse ; les modifications restent en mémoire et sont retentées |
| Verrou par élément ouvert (Web Locks) | Un second onglet est en lecture seule, puis prend la main |
| Restauration dans un profil invisible, relue, puis basculée en une opération | Une panne ne laisse jamais de profil incomplet |
| Adresses après `#` et chemins relatifs | L'actualisation fonctionne sur tout hébergeur, à la racine ou dans un sous-dossier |
| Politique de sécurité dans la page publiée | Le navigateur bloque tout contact avec un autre serveur |
| Contenus enregistrés en JSON, sauf les documents (`fichiers`) | Sauvegarde simple et vérifiable ; règle à respecter aussi pour le bureau numérique |
| TypeScript 6 plutôt que 7 | La version 7 plante dans le dossier de travail actuel ; à réessayer plus tard |
| pdf.js, livré avec le site et chargé à la demande | Lecture des PDF sans serveur ni contact extérieur |
| Texte du PDF enregistré à côté du document | Recherche immédiate, sans relire le PDF |
| Contenus publiés et privés au même format, validés en entier avant usage | Une seule logique ; un fichier anormal ou un bilan déséquilibré est refusé |
| Textes des cours affichés comme du texte, jamais comme du HTML | Un fichier importé ne peut pas exécuter de code |
| Lien syllabus et PDF par empreinte SHA-256, modifiable à la main | Les pages s'ouvrent même si le fichier est renommé |
| Montants en centimes entiers | Aucune erreur d'arrondi |
| Génération, bureau et correction séparés de l'affichage | Un modèle d'exercice s'ajoute sans toucher aux pages |
| Exercice généré enregistré en entier, corrigé recalculé et vérifié avant affichage | Un ancien exercice reste identique, un exercice incohérent n'est jamais proposé |
| Une tentative validée n'est plus modifiable | L'historique reste fidèle |
| Dessins enregistrés comme des tracés, en proportions de leur cadre | Ils se déplacent et s'agrandissent sans perte, et restent légers |
| Examens préparés à l'avance par `scripts/preparer-examens.mjs` et enregistrés dans le contenu | Rien n'est créé au moment de commencer ; chaque corrigé est contrôlé par les tests |
| Images d'annexes intégrées au fichier de cours, en PNG, JPEG ou WebP seulement | Aucun contact extérieur, aucun code caché dans une image |
| Compte présent en T et en fiche : seul le plus complet est corrigé | Une erreur n'est jamais comptée deux fois |
| Pages chargées à la demande, puis préparées après l'accueil | Premier affichage plus rapide, et pages disponibles même si la connexion se coupe ensuite |
| Mise en ligne lancée à la main par `scripts/publier.mjs` (code dans la branche `code`, site construit dans `main`), précédée des tests et d'un contrôle du contenu | Rien ne se publie par accident |
| Aucun calcul automatique dans le bureau | Le raisonnement appartient à l'étudiant ; l'équilibre se vérifie sur demande, jamais en examen |

## Format des cours `.kpcours` (version 1)

- JSON : sources, comptes propres au cours, matières, chapitres, notions, compétences, exercices et corrigés. Types dans `src/contenu/types.ts`.
- Les paquets sont réunis par identifiant de matière et de chapitre.
- Augmenter `revision` à chaque nouvelle version d'un même fichier.

## Format de sauvegarde `.komptpas` (version 1)

- En-tête lisible sans mot de passe : versions du site, du format et des données, date, paramètres de chiffrement. Aucune donnée personnelle.
- Contenu en blocs de 1 Mo, chacun avec une empreinte SHA-256, puis une empreinte globale.
- Chiffrement facultatif : AES-256-GCM, clé dérivée par PBKDF2-SHA-256 (600 000 itérations), sel et nonce aléatoires.
- Ordre des contrôles : en-tête, versions, intégrité, mot de passe, versions à nouveau, contenu.
- Changement de structure du fichier : augmenter `VERSION_FORMAT`. Changement des enregistrements : augmenter `VERSION_DONNEES`, ajouter une migration dans `migrations.ts` et une étape dans `base.ts`.
- La version du site doit augmenter à chaque publication (`package.json`).

## Choix par défaut, modifiables

- Une case vide n'est jamais une erreur. Elle le devient seulement si elle fausse une réponse écrite ensuite.
- Deux sauvegardes ne sont jamais fusionnées : la seconde se restaure dans un nouveau profil, à côté du premier.
- Quand le syllabus ne permet pas de trancher, le corrigé accepte les réponses défendables et l'explique ; il ne choisit pas un montant absent.
- Mac et Windows ont la même importance. Tout ce qui change d'un appareil à l'autre est dans `src/interface/appareil.ts`.
- Safari peut effacer les données d'un site après 7 jours sans clic ni frappe (documentation de WebKit). Le site le signale dans Safari et conseille Chrome, Edge ou Firefox.
- La restauration crée un nouveau profil ; remplacer un profil demande une confirmation.
- Rappel de sauvegarde après 7 jours sans export pour un nouveau profil, puis 14 jours si du travail a changé.
- Mot de passe de sauvegarde : 8 caractères minimum, avertissement s'il est faible.
- Le nombre de profils n'est pas bloqué à trois, pour ne jamais empêcher une restauration.
- « Continuer mon apprentissage » propose des suggestions facultatives, sous les accès principaux.
- Examen avec durée : le temps continue si la page est fermée, puis le travail est remis automatiquement.
- En apprentissage, seules les erreurs encore présentes à la validation entrent dans « Mes erreurs ».
- Les libellés sont comparés, mais jamais pénalisés automatiquement.
- Examens : sans les documents importés ; plan comptable et calculatrice selon l'examen.
- La progression compte les notions par état, sans pourcentage global.
- Une combinaison d'exercices reste dans un même niveau et contient un seul grand travail ; les autres parties sont des réponses courtes.
- Les explications publiées sont créées par `scripts/preparer-notions.mjs`, les examens par `scripts/preparer-examens.mjs`, à lancer dans cet ordre.
- Dans les exercices B2, la vente d'un bien se fait sans TVA, et le taux d'ONSS patronale (25 %) est une donnée choisie pour l'exercice.
- Les numéros de comptes sont ceux du PCMN belge. Règle, variantes et exceptions : [COMPTES.md](COMPTES.md).
