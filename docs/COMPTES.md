# Numéros de comptes : règle et exceptions

Référence : le PCMN belge (arrêté royal du 29 avril 2019, liste dans `src/contenus/pcmn.json`). Décision du 29 décembre 2026.

## Règle de correction
- Le numéro du corrigé est accepté, ainsi que ses subdivisions (40001 pour 400) et son groupe (40 pour 400, avec un conseil d'être plus précis).
- Un autre compte du même groupe est refusé si le PCMN lui donne un autre sens : 621 pour 620, 163 pour 164, 407 pour 400. Avant la version 0.6.0, il passait si le nom était juste.
- Les numéros que le PCMN réunit sous un seul intitulé se valent : 700 à 707, 743 à 749, 550 à 559.
- Un compte qui se retire d'un actif (2409, 349, 409) n'est jamais confondu avec cet actif. Son groupe seul (24) est accepté si le nom dit bien « amortissements » ou « réductions de valeur ».
- Un compte en T ouvert avec un mauvais numéro est signalé comme une erreur de compte, jamais comme « pas encore fait ».
- Un essai garde la copie de son exercice : ses numéros acceptés ne changent pas pendant l'essai.
- Les groupes sans subdivision officielle (14, 23, 24, 42, 61) laissent l'entreprise choisir : 240 ou 241 sont acceptés.

## Variantes voulues, dans les exercices du site
| Compte du corrigé | Aussi accepté | Raison |
|---|---|---|
| 741 Plus-value | 763 | Vente courante ou non récurrente : l'énoncé ne tranche pas. |
| 641 Moins-value | 663 | Même raison. |
| 638 Dotation pour litige | 662 | Même raison. |
| 411 TVA récupérée sur une créance perdue | 451 | Convention à confirmer. |
| 452 Impôts à payer | 450 | Impôt estimé ou enrôlé. |

## Exceptions du cours privé, à confirmer par le professeur
| Cours | Numéro | Situation | Choix |
|---|---|---|---|
| B1 | 656 Escomptes accordés | Numéro du syllabus. Dans le PCMN, 656 désigne les provisions à caractère financier. | Affiché, et 653 ou 657 acceptés. Une remarque l'explique dans les trois exercices concernés. Rien n'est tranché. |
| B1 | 56 Compte courant postal | Ancien numéro, absent du PCMN actuel. | Accepté à côté de 55. |
| B2 | 404 et 444 | Produits à recevoir, factures à recevoir. | Acceptés à côté de 491 et 492 : certains énoncés parlent d'une facture qui n'est pas arrivée. |

## Exception retirée
- B2, 163 pour un litige : dans le PCMN actuel, 163 est réservé aux obligations environnementales, et le cours utilise 1647. Retiré dans la révision 2 du fichier B2.
