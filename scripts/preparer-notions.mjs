/**
 * Ajoute au contenu publié les explications rédigées par KOMPT'PAS pour la TVA, le personnel, la fin
 * d'exercice et le B2 : `node scripts/preparer-notions.mjs`. Aucun texte ne vient d'un syllabus.
 * Relancer le script remplace ces notions sans toucher aux autres.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const def = (terme, texte) => ({ type: 'definition', terme, texte });
const etapes = (...elements) => ({ type: 'liste', ordonnee: true, elements });
const attention = (texte) => ({ type: 'attention', texte });
const regle = (texte) => ({ type: 'regle', texte, source: 'pcmn-entreprises' });
const ecriture = (legende, ...lignes) => ({ type: 'tableau', legende, entetes: ['N° compte', 'Libellé', 'Débit', 'Crédit'], lignes });
const tableau = (legende, entetes, ...lignes) => ({ type: 'tableau', legende, entetes, lignes });
const notion = (id, titre, competences, ...blocs) => ({ id, titre, origine: 'komptpas', competences: Object.entries(competences).map(([k, intitule]) => ({ id: k, intitule })), blocs });
const chapitre = (id, numero, titre, resume, ...notions) => ({ id, numero, titre, resume, notions, exercices: [] });

const B1 = [
  chapitre('tva', 9, 'La taxe sur la valeur ajoutée', "La TVA traverse l'entreprise : elle la reçoit de ses clients, la paie à ses fournisseurs et règle la différence avec l'État.",
    notion('kp-tva-calcul', 'Calculer la TVA d’une facture', { 'tva-calculer': 'Calculer la TVA, le total et le prix hors TVA' },
      def('Prix hors TVA', 'Le prix du bien ou du service, sans la taxe. On écrit aussi HTVA.'),
      def('Prix TVA comprise', 'Le prix hors TVA plus la TVA. C’est ce que le client paie. On écrit aussi TVAC.'),
      tableau('Trois calculs à connaître, avec une TVA de 21 %', ['Tu cherches', 'Calcul', 'Exemple'], ['La TVA', 'prix hors TVA × 21 %', '500,00 × 21 % = 105,00'], ['Le total', 'prix hors TVA + TVA', '500,00 + 105,00 = 605,00'], ['Le prix hors TVA', 'total ÷ 1,21', '605,00 ÷ 1,21 = 500,00']),
      attention("Si la facture propose un escompte, la TVA se calcule sur le montant hors TVA diminué de cet escompte, même si le client n'en profite pas."),
      attention('Pour retrouver le prix hors TVA, ne calcule pas 21 % du total : la TVA est comptée sur le prix hors TVA, pas sur le total.')),
    notion('kp-tva-ecritures', 'Enregistrer la TVA au journal', { 'tva-ecritures': 'Passer une facture avec TVA au journal' },
      regle('La TVA payée sur les achats va en 411 TVA à récupérer. La TVA reçue sur les ventes va en 451 TVA à payer.'),
      ecriture('Achat à crédit de marchandises, 500 € hors TVA', ['604', 'Achats de marchandises', '500,00', ''], ['411', 'TVA à récupérer', '105,00', ''], ['440', 'Fournisseurs', '', '605,00']),
      ecriture('Vente à crédit, 800 € hors TVA', ['400', 'Clients', '968,00', ''], ['70', 'Ventes', '', '800,00'], ['451', 'TVA à payer', '', '168,00']),
      attention("Au paiement de la facture, la TVA ne revient plus : elle a déjà été inscrite. Seules la dette ou la créance et la banque bougent."))),
  chapitre('declaration-tva', 10, 'La déclaration TVA', "À la fin de chaque période, l'entreprise compare la TVA reçue et la TVA payée.",
    notion('kp-tva-solde', 'Trouver le solde de TVA', { 'tva-solde': "Calculer la TVA à payer ou à récupérer d'une période" },
      etapes('Additionne la TVA de toutes les ventes : elle est due à l’État.', 'Additionne la TVA de tous les achats, services et investissements : elle est déductible.', 'Fais la différence.'),
      tableau('Lire le résultat', ['Situation', 'Conclusion', 'Grille'], ['TVA due plus grande', "L'entreprise paie la différence", '71'], ['TVA déductible plus grande', "L'entreprise récupère la différence", '72']),
      { type: 'texte', texte: 'Dans la déclaration, la TVA due sur les ventes se place en grille 54 et la TVA déductible en grille 59.' },
      attention("La TVA n'est ni une charge ni un produit : l'entreprise la fait seulement passer."))),
  chapitre('personnel', 13, "L'entreprise et son personnel", "Le salaire brut se partage entre le travailleur, l'ONSS et l'État. L'employeur ajoute sa propre cotisation.",
    notion('kp-salaire-calcul', 'Passer du brut au net', { 'salaire-calculer': "Calculer le net à payer et le coût pour l'employeur" },
      etapes("Calcule l'ONSS personnelle : 13,07 % du brut pour un employé, 13,07 % de 108 % du brut pour un ouvrier.", 'Retire-la du brut : tu obtiens le salaire imposable.', 'Retire le précompte professionnel : tu obtiens le net.'),
      tableau('Une employée à 3 000 € brut, avec 500 € de précompte', ['Étape', 'Montant (€)'], ['Salaire brut', '3 000,00'], ['ONSS personnelle', '− 392,10'], ['Salaire imposable', '2 607,90'], ['Précompte professionnel', '− 500,00'], ['Net à payer', '2 107,90']),
      def('ONSS patronale', "La cotisation payée par l'employeur, en plus du salaire brut. Le travailleur ne la voit pas sur son net."),
      attention("Le coût pour l'employeur est le brut plus l'ONSS patronale, jamais le net.")),
    notion('kp-salaire-ecritures', 'Enregistrer les salaires', { 'salaire-ecritures': 'Passer les salaires, les cotisations et leurs paiements' },
      ecriture('Salaire de 3 000 € brut', ['620', 'Rémunérations', '3 000,00', ''], ['454', 'ONSS à payer', '', '392,10'], ['453', 'Précomptes retenus', '', '500,00'], ['455', 'Rémunérations à payer', '', '2 107,90']),
      ecriture("ONSS patronale de 750 €", ['621', 'Cotisations patronales', '750,00', ''], ['454', 'ONSS à payer', '', '750,00']),
      attention("Le paiement n'est pas une charge : il fait disparaître une dette. Débite 453, 454 ou 455 et crédite la banque."))),
  chapitre('fin-exercice', 14, "Les opérations de fin d'exercice", "Au 31 décembre, on ajuste les comptes pour qu'ils montrent la réalité de l'année.",
    notion('kp-amortir', 'Amortir un bien', { 'amortissement-calculer': 'Calculer un amortissement et une valeur comptable nette', 'fin-amortissement': "Passer l'écriture d'amortissement" },
      def('Amortissement', "La part du prix d'achat d'un bien durable mise en charge chaque année."),
      def('Valeur comptable nette', "Le prix d'achat moins tous les amortissements déjà passés."),
      ecriture('Une machine de 10 000 €, amortie en 5 ans', ['630', 'Dotations aux amortissements', '2 000,00', ''], ['2309', 'Amortissements actés sur machines', '', '2 000,00']),
      attention("Le compte de la machine garde son prix d'achat. L'amortissement va dans un compte séparé, qui se termine par 9.")),
    notion('kp-varier-stock', 'Ajuster les stocks', { 'fin-stock': 'Passer la variation des stocks' },
      etapes('Compare le stock de l’inventaire au stock de départ.', 'Si le stock augmente, débite le stock et crédite la variation.', 'Si le stock diminue, débite la variation et crédite le stock.'),
      tableau('Quel compte de variation ?', ['Stock', 'Compte de stock', 'Variation'], ['Marchandises', '34', '6094'], ['Matières premières', '30', '6090'], ['Produits finis', '33', '713']),
      attention('On inscrit seulement la différence, pas la valeur totale du stock.'))),
];

const B2 = [
  chapitre('b2-stocks', 2, 'La variation des stocks', "L'inventaire donne le stock réel. L'écriture ajuste la comptabilité.",
    notion('kp-b2-stocks', 'Passer la variation des stocks', { 'kp-stocks': 'Calculer et passer une variation de stock' },
      etapes('Variation = stock final − stock initial.', 'Hausse : stock au débit, variation au crédit.', 'Baisse : variation au débit, stock au crédit.'),
      ecriture('Le stock de marchandises passe de 8 000 € à 9 500 €', ['34', 'Marchandises', '1 500,00', ''], ['6094', 'Variation des stocks de marchandises', '', '1 500,00']),
      attention('Pour les produits finis, la variation se place en 713, un compte de produits. Le sens ne change pas : une hausse se crédite.'))),
  chapitre('b2-amortissements', 3, 'Les amortissements et les réductions de valeur', "Un bien durable perd de la valeur. L'amortissement répartit son prix sur les années d'utilisation.",
    notion('kp-b2-amortir', 'Amortir en fin d’exercice', { 'kp-amortir': "Calculer et passer l'amortissement de l'année" },
      etapes("Divise le prix d'achat par la durée, ou multiplie-le par le taux.", 'Débite la dotation (630).', "Crédite les amortissements actés du bien, un compte qui se termine par 9."),
      ecriture('Du mobilier de 6 000 €, amorti en 10 ans', ['630', 'Dotations aux amortissements', '600,00', ''], ['2409', 'Amortissements actés sur mobilier', '', '600,00']))),
  chapitre('b2-plus-values', 4, 'Les plus-values et moins-values sur immobilisations', 'Vendre un bien durable rapporte rarement sa valeur comptable exacte : la différence est un gain ou une perte.',
    notion('kp-b2-cession', 'Vendre un bien durable', { 'kp-cession-calculer': 'Calculer une plus-value ou une moins-value', 'kp-cession-ecriture': "Passer l'écriture de vente d'un bien" },
      def('Plus-value', 'Le bien est vendu plus cher que sa valeur comptable nette.'),
      def('Moins-value', 'Le bien est vendu moins cher que sa valeur comptable nette.'),
      etapes("Amortis le bien jusqu'à la vente.", 'Calcule sa valeur comptable nette.', 'Compare-la au prix de vente.', "Fais sortir le prix d'achat, au crédit, et les amortissements, au débit."),
      ecriture('Machine de 10 000 €, amortie pour 6 000 €, vendue 4 500 €', ['55', 'Banque', '4 500,00', ''], ['2309', 'Amortissements actés sur machines', '6 000,00', ''], ['23', 'Machines', '', '10 000,00'], ['741', 'Plus-value', '', '500,00']),
      attention("Le produit n'est pas le prix de vente : seule la différence avec la valeur comptable nette est un gain ou une perte."))),
  chapitre('b2-creances', 5, 'Les réductions de valeur sur créances', 'Quand un client risque de ne pas payer, la comptabilité doit le montrer.',
    notion('kp-b2-creances', 'Traiter un client douteux', { 'kp-creances': 'Passer les écritures de créances douteuses' },
      etapes('Transfère la créance de 400 vers 407, TVA comprise.', 'Estime la perte probable sur le montant hors TVA.', 'Débite 634 et crédite 409.'),
      ecriture('Créance de 1 210 € (1 000 € hors TVA), perte probable de 40 %', ['407', 'Créances douteuses', '1 210,00', ''], ['400', 'Clients', '', '1 210,00'], ['634', 'Réductions de valeur sur créances', '400,00', ''], ['409', 'Réductions de valeur actées', '', '400,00']),
      { type: 'texte', texte: 'Si la perte devient certaine, la créance disparaît. Le montant hors TVA va en 642 et la TVA est récupérée auprès de l’État.' },
      attention("La perte se calcule hors TVA : l'entreprise peut récupérer la TVA d'une facture jamais payée."))),
  chapitre('b2-provisions', 6, 'Les provisions pour risques et charges', 'Un risque né cette année pèse sur cette année, même si la facture arrive plus tard.',
    notion('kp-b2-provisions', 'Créer, utiliser et reprendre une provision', { 'kp-provisions': 'Passer les écritures de provision' },
      def('Provision', "Une somme mise de côté dans les comptes pour une dépense probable, dont le montant exact n'est pas encore connu."),
      ecriture('Procès probable : 5 000 €', ['638', 'Provisions pour autres risques et charges', '5 000,00', ''], ['164', 'Provision pour litiges', '', '5 000,00']),
      attention("Une provision n'est pas une réduction de valeur : elle concerne une dépense future, pas la perte de valeur d'un actif."),
      attention('Quand la provision ne sert plus, on passe l’écriture dans l’autre sens.'))),
  chapitre('b2-reclassement', 7, 'Le reclassement des dettes', "Chaque année, une partie d'un emprunt long devient payable dans l'année.",
    notion('kp-b2-reclassement', "Changer de compte la part à payer dans l'année", { 'kp-reclassement': "Reclasser une dette échéant dans l'année" },
      etapes('Cherche ce qui doit être remboursé dans les douze prochains mois.', 'Débite 17 pour ce montant.', 'Crédite 42 pour le même montant.'),
      ecriture('Emprunt de 50 000 €, dont 10 000 € à payer l’an prochain', ['17', "Dettes à plus d'un an", '10 000,00', ''], ['42', "Dettes à plus d'un an échéant dans l'année", '', '10 000,00']),
      attention("Rien n'est payé ce jour-là : la banque ne bouge pas et le total des dettes reste le même."))),
  chapitre('b2-regularisation', 8, 'Les comptes de régularisation', 'Chaque charge et chaque produit doivent être comptés dans la bonne année.',
    notion('kp-b2-regularisation', 'Choisir et utiliser un compte de régularisation', { 'kp-regularisation-choisir': 'Choisir le compte et calculer la part à régulariser', 'kp-regularisation-ecriture': 'Passer une écriture de régularisation' },
      tableau('Les quatre comptes', ['Situation au 31/12', 'Compte', 'Écriture'], ["Charge déjà payée, pour l'année suivante", '490 Charges à reporter', '490 au débit, charge au crédit'], ["Produit gagné, pas encore reçu", '491 Produits acquis', '491 au débit, produit au crédit'], ["Charge de l'année, pas encore payée", '492 Charges à imputer', 'charge au débit, 492 au crédit'], ["Produit déjà reçu, pour l'année suivante", '493 Produits à reporter', 'produit au débit, 493 au crédit']),
      { type: 'texte', texte: "**Exemple :** une assurance de 1 200 € payée le 01/09/n pour douze mois couvre 4 mois de n et 8 mois de n+1. La part à reporter est de 1 200 × 8 ÷ 12 = 800 €." },
      attention("Compte les mois sur tes doigts si besoin : l'erreur la plus fréquente est d'inverser la part de cette année et celle de l'année suivante."))),
  chapitre('b2-affectation', 9, 'L’affectation du résultat', "Une fois le bénéfice connu, la société décide où il va : réserves, actionnaires ou année suivante.",
    notion('kp-b2-affectation', 'Répartir le bénéfice', { 'kp-affectation-calculer': "Calculer la répartition du bénéfice", 'kp-affectation-ecriture': "Passer les écritures d'affectation" },
      etapes("Retire la perte reportée, s'il y en a une.", "Dans une société anonyme, mets 5 % en réserve légale, jusqu'à ce que cette réserve atteigne 10 % du capital.", 'Calcule les dividendes.', 'Reporte le reste.'),
      ecriture('Bénéfice de 20 000 €, dont 12 000 € de dividendes', ['692', 'Dotation à la réserve légale', '1 000,00', ''], ['130', 'Réserve légale', '', '1 000,00'], ['694', 'Rémunération du capital', '12 000,00', ''], ['471', "Dividendes de l'exercice", '', '12 000,00'], ['693', 'Bénéfice à reporter', '7 000,00', ''], ['140', 'Bénéfice reporté', '', '7 000,00']),
      attention("Vérifie toujours le plafond : si la réserve est presque à 10 % du capital, on ajoute seulement ce qui manque."))),
];

const FICHIER = 'src/contenus/komptpas-b1.json';
const paquet = JSON.parse(readFileSync(FICHIER, 'utf8'));
const poser = (matiere, chapitres) => {
  const ids = new Set(chapitres.map((c) => c.id));
  matiere.chapitres = [...matiere.chapitres.filter((c) => !ids.has(c.id)), ...chapitres].sort((a, b) => a.numero - b.numero);
};
poser(paquet.matieres.find((m) => m.id === 'comptabilite-generale-b1'), B1);
let b2 = paquet.matieres.find((m) => m.id === 'comptabilite-generale-b2');
if (!b2) paquet.matieres.push((b2 = { id: 'comptabilite-generale-b2', niveau: 'B2', titre: 'Comptabilité générale', chapitres: [] }));
poser(b2, B2);
paquet.revision = Math.max(paquet.revision, 4);
writeFileSync(FICHIER, `${JSON.stringify(paquet, null, 2)}\n`);
console.log(paquet.matieres.map((m) => `${m.niveau} : ${m.chapitres.length} chapitres`).join(', '));
