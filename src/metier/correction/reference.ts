/** Présente la solution de référence sur un bureau, avec les mêmes éléments que ceux de l'étudiant. */
import { ajouter, creerElement, ligneBilan, nouvelleFeuille } from '../bureau/contenu';
import type { Bilan, CompteT, ContenuBureau, Journal, LigneJournal, TableauReponses } from '../bureau/types';
import { CLES_RUBRIQUES, compteDe, mouvements, postesBilan, RUBRIQUES, soldes, totalBilan } from '../exercices/comptabilite';
import type { Exercice } from '../exercices/types';
import { ecrireMontant } from '../montants';

/** Place donnée aux noms de comptes, pour qu'ils se lisent en entier. */
const LARGEURS: Partial<Record<string, number>> = { date: 58, piece: 62, compte: 72, libelle: 350, debit: 94, credit: 94 };
const LARGEUR_COMPTE = 355;

export function travailDeReference({ resolution }: Exercice): ContenuBureau {
  let contenu: ContenuBureau = { feuilles: [nouvelleFeuille()], elements: [] };
  const poser = (element: Parameters<typeof ajouter>[1], hauteur: number) => {
    contenu = ajouter(contenu, { ...element, feuilleId: contenu.feuilles.at(-1)!.id }, new Map([[element.id, hauteur], ...contenu.elements.map((e) => [e.id, hauteurs.get(e.id) ?? hauteur] as const)]));
    hauteurs.set(contenu.elements.at(-1)!.id, hauteur);
  };
  const hauteurs = new Map<string, number>();
  const feuille = contenu.feuilles[0]!.id;

  if (resolution.questions.length > 0) {
    const element = creerElement('reponses', feuille) as TableauReponses;
    element.valeurs = Object.fromEntries(
      resolution.questions.map((q) => [q.id, typeof q.attendu === 'number' ? ecrireMontant(q.attendu) : q.attendu[0]!]),
    );
    poser(element, 80 + resolution.questions.length * 48);
  }

  if (resolution.travaux.includes('journal')) {
    const element = creerElement('journal', feuille) as Journal;
    element.colonnes = element.colonnes.map((c) => ({ ...c, largeur: LARGEURS[c.role] ?? c.largeur }));
    element.lignes = resolution.operations.flatMap((operation, i): LigneJournal[] => [
      ...(i > 0 ? [{}] : []),
      // Les comptes débités sont écrits avant les comptes crédités.
      ...[...operation.lignes]
        .sort((a, b) => (a.sens === b.sens ? 0 : a.sens === 'D' ? -1 : 1))
        .map((ligne, rang) => {
          const compte = compteDe(resolution, ligne.cle);
          return {
            date: rang === 0 ? operation.date : '',
            piece: rang === 0 ? operation.numero : '',
            compte: compte.numeros[0] ?? '',
            libelle: compte.intitule,
            [ligne.sens === 'D' ? 'debit' : 'credit']: ecrireMontant(ligne.montant),
          };
        }),
    ]);
    poser(element, 80 + element.lignes.length * 28);
  }

  if (resolution.travaux.includes('comptes')) {
    const parCompte = soldes(resolution);
    for (const compte of resolution.comptes) {
      const lies = mouvements(resolution).filter((m) => m.cle === compte.cle);
      if (lies.length === 0) continue;
      const element = creerElement('compteT', feuille) as CompteT;
      const [d, c] = (['D', 'C'] as const).map((s) => lies.filter((m) => m.sens === s)) as [typeof lies, typeof lies];
      const valeur = parCompte.get(compte.cle)!;
      element.numero = resolution.numerosExiges ? (compte.numeros[0] ?? '') : '';
      element.intitule = compte.intitule;
      element.largeur = LARGEUR_COMPTE;
      element.lignes = Array.from({ length: Math.max(d.length, c.length) }, (_, i) => ({
        refD: d[i] ? `(${d[i].numero})` : '',
        debit: d[i] ? ecrireMontant(d[i].montant) : '',
        refC: c[i] ? `(${c[i].numero})` : '',
        credit: c[i] ? ecrireMontant(c[i].montant) : '',
      }));
      element.cloture = true;
      element.solde = ecrireMontant(Math.abs(valeur));
      element.sensSolde = valeur > 0 ? 'SD' : valeur < 0 ? 'SC' : '';
      poser(element, 150 + element.lignes.length * 26);
    }
  }

  if (resolution.travaux.includes('bilan')) {
    const element = creerElement('bilanSimple', feuille) as Bilan;
    element.largeurMontant = 84;
    const postes = postesBilan(resolution);
    const cote = (nom: 'actif' | 'passif') => [
      ...CLES_RUBRIQUES.filter((r) => RUBRIQUES[r].cote === nom && postes.some((p) => p.rubrique === r)).flatMap((r) => {
        const lignes = postes.filter((p) => p.rubrique === r);
        return [
          { ...ligneBilan('rubrique', RUBRIQUES[r].intitule), montant: ecrireMontant(lignes.reduce((t, p) => t + p.montant, 0)) },
          ...lignes.map((p) => ({ ...ligneBilan('poste', p.intitule), montant: ecrireMontant(p.montant) })),
        ];
      }),
      { ...ligneBilan('total', nom === 'actif' ? "Total de l'actif" : 'Total du passif'), montant: ecrireMontant(totalBilan(resolution, nom)) },
    ];
    element.actif = cote('actif');
    element.passif = cote('passif');
    poser(element, 80 + Math.max(element.actif.length, element.passif.length) * 28);
  }
  return contenu;
}
