# Publication

Le site est en ligne à l'adresse `https://komptpas.github.io/`. Une nouvelle version n'est publiée que si tu le demandes.

## Vérifications

- [x] Adresse choisie : `https://komptpas.github.io/`. Les données de chaque étudiant sont liées à cette adresse : en changer oblige chacun à exporter puis restaurer une sauvegarde.
- [x] Compte GitHub `komptpas` et dépôt public `komptpas.github.io` créés. Ne pas y mettre d'autre projet : il partagerait le même espace de stockage.
- [x] Essais automatiques sur Firefox et sur WebKit, le moteur de Safari (25 décembre 2026).
- [x] Raccourcis, zoom et sauvegarde essayés en simulant un Mac (25 décembre 2026).
- [x] Site ouvert et utilisé sur un vrai Mac (28 décembre 2026).
- [ ] Sur ce Mac, restaurer une sauvegarde faite sur le PC.
- [x] Essai avec NVDA, un lecteur d'écran, dans Edge (28 décembre 2026).
- [x] Sauvegarde faite sur un ordinateur Windows, puis restaurée à l'identique sur un autre, avec Chrome et Firefox (ordinateurs prêtés par GitHub, données inventées, 28 décembre 2026).

## Essai sur un second ordinateur

1. Sur le premier ordinateur, ouvre **Paramètres et données**, puis crée une sauvegarde avec mot de passe.
2. Copie le fichier `.komptpas` sur une clé USB.
3. Copie aussi `KOMPTPAS-essai.zip`, qui contient le site et de quoi l'ouvrir sans installation (Windows).
4. Sur le second ordinateur, extrais le ZIP, double-clique sur « Ouvrir KOMPTPAS » et choisis « J'ai déjà une sauvegarde ».
5. Essaie d'abord un mauvais mot de passe : le site doit refuser, sans rien changer.
6. Saisis le bon mot de passe, puis restaure.
7. Vérifie un PDF importé, une feuille du bureau, une correction, une note et tes favoris.

Sur un Mac, utilise `KOMPTPAS-Mac.zip` : les étapes sont dans son fichier `LISEZ-MOI`. Rien à installer.

## Essai court sur un autre navigateur

1. Crée un profil, écris une note, recharge : la note est là.
2. Importe un PDF et change de page.
3. Fais un exercice : compte en T, trait au stylo, calculatrice, validation, correction.
4. Exporte une sauvegarde, puis restaure-la dans un nouveau profil.
5. Imprime une feuille en PDF.
6. Sur Mac : sur le bureau, essaie Cmd + Z, Cmd + C puis Cmd + V, Cmd + K et le pincement du pavé tactile, dans Safari et dans Chrome.

## Publier

1. Augmenter `version` dans `package.json` si le site a changé pour les étudiants.
2. Enregistrer les modifications dans Git, puis envoyer la branche `code`.
3. Envoyer la branche `code` : GitHub met le site en ligne lui-même (« Mise en ligne », onglet Actions), sans dépendre d'un ordinateur. Les tests, la construction et le contrôle du contenu sont refaits ; une erreur bloque l'envoi.

La branche `code` contient le projet. La branche `main` contient le site construit : GitHub Pages la publie. Ne pas y écrire à la main.

## À savoir

- Toute personne qui a l'adresse peut ouvrir le site. Elle n'y trouve aucune donnée d'étudiant.
- Le code envoyé dans un dépôt public est visible aussi, y compris ces documents.
- GitHub Pages ne permet pas d'envoyer des en-têtes de sécurité. Les règles sont donc écrites dans la page : elles bloquent les contacts extérieurs, mais ne peuvent pas interdire à un autre site d'afficher KOMPT'PAS dans un cadre.
- Pour un autre hébergeur, il suffit de déposer le contenu de `dist`.
- Pour revenir en arrière, republier la version précédente grâce à son étiquette (`v0.5.2` avant la 0.6.0), sauf si la version des données a augmenté entre-temps. Les versions sont décrites dans [JOURNAL.md](JOURNAL.md).
