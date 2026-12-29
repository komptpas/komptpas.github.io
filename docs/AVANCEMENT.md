# Avancement

## Phase 1 : fondations (terminée le 25 décembre 2026)

**Réalisé**
- Identité visuelle, menu de dix entrées, adaptation ordinateur, tablette et téléphone.
- Accueil relié aux vraies données, sans contenu fictif.
- Profils : créer, ouvrir, renommer, supprimer.
- Enregistrement automatique et reprise exacte (texte, curseur, défilement).
- Notes écrites, avancées en phase 1 pour éprouver l'enregistrement et la reprise sur un vrai contenu.
- Sauvegarde complète avec ou sans mot de passe, restauration, rappel de sauvegarde.
- Paramètres, stockage et page d'aide.

**Vérifié automatiquement** : 66 tests (`npm test`).

**Vérifié à la main, site construit, navigateur Chromium** : création de profil, note, rechargement, deux onglets, export chiffré puis restauration sur une autre adresse et dans un sous-dossier, fichier abîmé, mauvais mot de passe, version plus récente, remplacement d'un profil, trois tailles d'écran avec le texte le plus grand, blocage des contacts extérieurs.

**Pas encore vérifié**
- Firefox et Safari.
- Un second ordinateur physique (obligatoire avant la publication).
- Lecteur d'écran réel.
- Véritable coupure de courant (seulement simulée).

## Phase 2 : cours et documents (terminée le 25 décembre 2026)

**Réalisé**
- Mes documents : import de PDF, lecture du texte, découpage proposé puis corrigeable, modification, suppression, refus des doublons.
- Lecteur : pages, zoom, annotations affichées ou masquées, recherche, reprise à la dernière page.
- Fichiers de cours `.kpcours` : import, remplacement, retrait.
- Mes cours : chapitre « Le bilan » (5 notions, un exemple résolu étape par étape), rédigé pour KOMPT'PAS et publiable.
- Fichier privé B1, hors de ce dossier (`../contenus-prives`) : 15 chapitres reliés aux pages, 14 exercices du chapitre 2 avec corrigés.
- Plan comptable : 481 comptes, recherche, comptes propres au cours affichés à part.

**Vérifié automatiquement** : 82 tests au total (`npm test`).

**Vérifié à la main, site construit, navigateur Chromium** : import du syllabus B1 de 238 pages, découpage, recherche, liens vers les pages, sauvegarde chiffrée avec ce PDF puis restauration identique, trois tailles d'écran.

**Limites**
- Seul le chapitre 2 a des explications et des exercices. Les 14 autres renvoient aux pages du syllabus.
- Aucun contenu B2 : le syllabus n'a pas été reçu.
- Les corrigés du chapitre 2 sont établis par KOMPT'PAS, pas par le professeur. 6.5 et 6.11 contiennent des points ambigus, signalés.
- Le lecteur ne lit ni images, ni schémas, ni écriture manuscrite.
- Le texte du PCMN est une coordination non officielle de la CNC ; aucune modification postérieure à 2019 trouvée, sans contrôle au Moniteur belge.

## Phase 3 : exercices et premier bureau (terminée le 25 décembre 2026)

**Réalisé**
- Exercices ciblés, combinés et de synthèse, filtres, historique, génération à la demande à partir de modèles vérifiés.
- Trois modes : apprentissage, pratique autonome, examen avec ou sans durée.
- Premier bureau : feuilles, comptes en T, livre-journal, bilans, tableau de réponses, zone de texte, énoncé flottant, plan comptable, zoom, annuler et rétablir, reprise exacte.
- Correction : première erreur, conséquences séparées, indice, méthode, solution, comparaison avec la référence.
- Mes erreurs, Ma progression, Favoris et à refaire, suggestions sur l'accueil.
- Chapitres publiables « Les comptes » et « Le livre-journal ». Fichier privé B1 en révision 2 : 14 exercices faisables dans le site.

**Vérifié automatiquement** : 143 tests au total (`npm test`), dont la correction des 14 corrigés du fichier privé.

**Vérifié à la main, site construit, navigateur Chromium** : saisie, déplacement, largeur, clôture, transfert entre feuilles, annuler et rétablir, zoom, rechargement, deux onglets, correction, erreur corrigée par un nouvel essai, fin automatique d'un examen, exercice combiné, trois tailles d'écran.

**Limites**
- Génération pour les chapitres 2, 4 et 6 seulement.
- 6.5 et 6.11 restent ambigus ; deux lignes de 6.5 acceptent plusieurs réponses. 1.1 est corrigé par ses réponses chiffrées ; 6.12 se fait sous forme de bilan par rubriques.
- Sur téléphone, le bureau sert surtout à consulter et à reprendre.
- Impression non vérifiée à la main.
- Fichier principal du site de plus de 500 ko : à découper en phase 5.

## Phase 4 : bureau complet et examens (terminée le 25 décembre 2026)

**Réalisé**
- Fiches de comptes et grand livre, à créer soi-même ou à préparer depuis les comptes en T (numéro et nom seulement).
- Clôture assistée ou tracée à la main, toutes deux reconnues par la correction.
- Modèles de journaux : classique, simple, commenté, libre, et modèles personnels.
- Calculatrice avec pourcentages, TVA et historique ; le résultat n'est placé que sur demande.
- Stylo, surligneur, gomme, traits, flèches, formes ; sélection multiple, copie, agrandissement.
- Annexes et PDF ouverts à plusieurs, déplaçables, réductibles, avec page et zoom conservés.
- Feuilles libres, raccourcis clavier avec liste, préférences du bureau, impression A4.
- Huit examens préparés (interrogations, synthèses, examens blancs), filtres, historique, note et correction.
- Longue synthèse à partir de documents : balance, factures, extrait de compte.

**Vérifié automatiquement** : 190 tests au total (`npm test`), dont le corrigé de chaque examen publié.

**Vérifié à la main, site construit, navigateur Chromium** : dessin, surligneur, gomme, déplacement, rechargement, annexes, calculatrice, remise d'un examen blanc, trois tailles d'écran. Impression contrôlée par un PDF produit avec le site.

**Limites**
- Les examens et les longues synthèses portent sur le bilan, les comptes et le livre-journal seulement. Ce sont des créations de KOMPT'PAS, pas des examens du professeur.
- Un stylet et un écran tactile réels n'ont pas été essayés, ni une imprimante réelle.
- Sur téléphone, les fenêtres couvrent presque toute la feuille : le bureau y sert surtout à consulter.

## Phase 5 : finalisation (en cours)

**Réalisé**
- Pages chargées à la demande, puis préparées en arrière-plan. Message clair si une page ne s'ouvre pas.
- Poignées et petits boutons du bureau plus faciles à saisir et plus visibles.
- Annexes et exercices : contrôle automatique avant publication, licences des composants, procédure de mise en ligne à lancer à la main.

**Vérifié automatiquement** : 196 tests (`npm test`). Aucune faille connue dans les composants (`npm audit`, 25 décembre 2026).

**Vérifié dans Edge, site construit**
- 17 pages, à taille normale et à 320 pixels de large (zoom de 400 %) : contrastes, noms des boutons, titres, débordements. Repère visible à chaque arrêt du clavier.
- Bureau de 30 feuilles et 240 éléments : ouverture, saisie, zoom et déplacement fluides.
- Deux navigateurs séparés, deux adresses, avec le syllabus de 238 pages : restauration identique avec et sans mot de passe, refus d'un fichier abîmé et d'un mauvais mot de passe, navigateur arrêté net pendant la restauration.

**Vérifié dans Firefox 162 et WebKit 27.2 (moteur de Safari, version Windows), avec Playwright**
- Note et reprise, import du syllabus et lecture du PDF, bureau, dessin, calculatrice, second onglet, examen, sauvegarde chiffrée et restauration identique, trois tailles d'écran.
- Corrigé ensuite : aspect des listes déroulantes, textes d'exemple trop pâles, pastille du profil écrasée, montants alignés à droite dans les tableaux.

**Mise en ligne** : 28 décembre 2026, à l'adresse `https://komptpas.github.io/`, avant les essais ci-dessous, à la demande du propriétaire du projet.

**Vérifié sur le site en ligne, avec des ordinateurs prêtés par GitHub** (dossier `essais`)
- Sauvegarde faite dans Edge, restaurée à l'identique sur un autre ordinateur Windows avec Chrome 159 et Firefox 162 ; raccourcis, dessin, calculatrice, PDF, impression.
- NVDA dans Edge : prénom, menu, titres, boîte de sauvegarde, compte en T au clavier.
- Corrigé ensuite : page blanche en trop à l'impression dans Firefox.
- Aucun Mac n'était disponible chez GitHub ce jour-là.

**Reste à faire** (voir [PUBLICATION.md](PUBLICATION.md))
- Sur un vrai Mac : le site fonctionne d'après son propriétaire (28 décembre 2026). Le détail des essais et le navigateur utilisé ne sont pas notés ; reste à confirmer la reprise d'une sauvegarde du PC.
- Impression depuis Safari.

## Fiabilisation (version 0.5.2, 29 décembre 2026)

**Corrigé**
- Une réponse laissée vide n'est plus une erreur : elle apparaît dans « Pas encore fait » et n'entre plus dans « Mes erreurs ». La note d'examen ne change pas : un point non fait n'est pas obtenu.
- Les anciennes réponses vides comptées comme erreurs sont reclassées à l'ouverture du profil. Rien n'est effacé.
- Les filtres précisent B1 ou B2.
- Avant de remplacer un profil par une sauvegarde, le site annonce le travail absent de celle-ci et conseille un nouveau profil.
- Un exercice peut accepter un écart d'arrondi de quelques centimes, s'il le prévoit.
- Cours privé B1 : quatre corrigés de TVA rectifiés, un montant introuvable dans le syllabus retiré, plusieurs réponses acceptées là où la convention est incertaine.

**Vérifié** : 206 tests. `essais/transfert.mjs` : deux navigateurs Edge vierges et deux adresses, avec cours, PDF, exercice corrigé, exercice en cours, dessin et deux avancées différentes.

**Reste à faire** : reprise d'une sauvegarde du PC sur le vrai Mac ; questions à poser au professeur.

## Entraînements TVA, salaires et B2 (version 0.6.0, 29 décembre 2026)

**Réalisé**
- 17 modèles d'exercices : TVA, déclaration, salaires, amortissements, stocks et mois complet en B1 ; stocks, vente d'un bien, créances douteuses, provisions, reclassement, régularisation, affectation et dossier d'inventaire en B2.
- Explications rédigées par KOMPT'PAS pour 4 chapitres B1 et 8 chapitres B2. Rien n'est repris des syllabus.
- 10 examens préparés : 4 en B1, 6 en B2.
- Ma progression : chapitres à ouvrir. Mes erreurs : 10 à la fois. Exercices : compétences proposées une fois le chapitre choisi.
- Bureau sur téléphone : fenêtres en bas de l'écran, une seule ouverte à la fois.
- Une erreur de calcul reportée sur plusieurs étapes ne compte plus qu'une fois.

**Contrôle avant publication**
- `tests/verification.test.ts` : 400 tirages pour chacun des 47 couples modèle et niveau, soit 18 800 exercices, recalculés depuis leur énoncé par un code séparé. Les 10 nouveaux examens aussi.
- `tests/comptes.test.ts` : numéros acceptés et refusés. Règle et exceptions dans [COMPTES.md](COMPTES.md).
- `essais/transfert.mjs` avec `ANCIEN` : profil créé en 0.5.2, mis à jour en 0.6.0, puis repris sur un second navigateur vierge qui se présente comme un Mac.
- Corrigé : mauvais numéro du même groupe accepté, tolérance d'arrondi perdue dans les combinaisons, réponses de même nom mélangées dans une combinaison, bien revendu plus cher que neuf.
- `tests/verification-anciens.test.ts` : même second calcul pour les neuf premiers types (400 tirages par niveau, 27 niveaux, 10 800 exercices) et les huit premiers examens, documents compris.
- 0.5.2 et 0.6.0 comparées sur 824 exercices et plus de 11 000 copies justes ou fausses : seuls changent les numéros de comptes et les noms écrits sans numéro.
- Corrigé : dates après le 31 janvier dans les longues synthèses et l'examen blanc 1, groupe d'un compte de correction refusé, compte mal numéroté annoncé « pas encore fait », nom exact sans numéro refusé.
- Pas refait pour cette version : Safari et Firefox. L'essai sur un vrai Mac sera fait par l'étudiant après la publication.

**À relire par une personne** : exercices avec le professeur. Les numéros suivent le PCMN belge. Pas de note de crédit dans les exercices de TVA : la convention du cours est incertaine.

## Suite

| Phase | Contenu | État |
|---|---|---|
| 2 | Analyse des PDF, premier chapitre, import et gestion des documents, fichier privé, PCMN | Terminée |
| 3 | Premier bureau, exercices, modes, corrections, erreurs, progression, favoris, suggestions | Terminée |
| 4 | Bureau complet (fiches et grand livre, calculatrice, dessin, annexes, modèles de journaux), raccourcis et préférences du bureau, feuilles libres, examens, longues synthèses | Terminée |
| 5 | Performances, tous navigateurs, second ordinateur, publication | En cours |
