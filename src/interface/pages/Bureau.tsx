import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { chargerCatalogue, documentDeSource } from '../../coordination/cours';
import { listerDocuments } from '../../coordination/documents';
import { activiteEssai, chargerEssai, terminer } from '../../coordination/exercices';
import { activiteFeuilles, chargerFeuillesLibres, enregistrerModeles, lireModeles, titreNote } from '../../coordination/feuillesLibres';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import { demanderVerrou, type EtatVerrou } from '../../coordination/verrous';
import type { DocumentImporte, Note, OutilRapide, Tentative, TypeAide } from '../../donnees/modeles';
import {
  ajouter,
  alignerComptes,
  collerGroupe,
  contientTravail,
  creerElement,
  deplacerElements,
  deplacerFeuille,
  dupliquerFeuille,
  fichesDepuisComptes,
  modeleDepuis,
  modifier,
  nouvelleFeuille,
  ouvrirDocument,
  repousser,
  supprimerElements,
  supprimerFeuille,
  type Creation,
  uneSeuleFenetre,
} from '../../metier/bureau/contenu';
import type { Crayon } from '../../metier/bureau/dessin';
import { LARGEUR_FEUILLE, type Dessin, type ElementBureau, type EtatEnonce, type ModeleJournal, type TravailBureau, type VueBureau } from '../../metier/bureau/types';
import { AideBureau } from '../bureau/AideBureau';
import { Calculatrice, CALCULATRICE_VIDE, type EtatCalculatrice } from '../bureau/Calculatrice';
import { estForme, type Outil } from '../bureau/Calque';
import { cleAnnexe, FenetresDocuments } from '../bureau/Documents';
import { Fenetre } from '../bureau/Fenetre';
import { Feuilles, NOMS, PLACE_BARRE, type ActionsFeuilles } from '../bureau/Feuilles';
import { BarreRapide, ListeRaccourcis, Outils, OUTILS_MAIN, Panneau, PanneauDocuments, ReglagesCrayon } from '../bureau/Outils';
import { estMac, facteurMolette, toucheCommande } from '../appareil';
import { LETTRES, type ActionLettre } from '../bureau/raccourcis';
import { useHistorique } from '../bureau/useHistorique';
import { Blocs } from '../composants/Blocs';
import { Confirmation } from '../composants/Dialogue';
import { EtatEnregistrement } from '../composants/EtatEnregistrement';
import { Icone } from '../composants/Icone';
import { Message } from '../composants/Message';
import { PlanComptable } from '../composants/PlanComptable';
import { messageErreur, NOMS_MODES } from '../texte';

export function Bureau() {
  const { id = '' } = useParams();
  return <Ouverture key={id} id={id} />;
}
/** Feuilles libres de « Notes et brouillons » : le même bureau, sans énoncé ni correction. */
export function BureauLibre() {
  const { id = '' } = useParams();
  return <Ouverture key={id} id={id} libre />;
}

interface Ouvert {
  tentative?: Tentative;
  note?: Note;
  travail: TravailBureau;
  documents: DocumentImporte[];
  syllabus?: { document: DocumentImporte; page: number };
  modeles: ModeleJournal[];
}

/** Page du syllabus importé d'où vient l'exercice. */
async function pageDuSyllabus(profilId: string, tentative: Tentative | undefined, documents: DocumentImporte[]) {
  const pages = tentative?.exercice.pages;
  if (!pages) return undefined;
  const document = documentDeSource(documents, (await chargerCatalogue(profilId)).sources.get(pages.source));
  return document && { document, page: pages.debut };
}

function Ouverture({ id, libre = false }: { id: string; libre?: boolean }) {
  const { profil, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const [verrou, setVerrou] = useState<EtatVerrou>('attente');
  const [essai, setEssai] = useState<(Ouvert & { verrou: EtatVerrou }) | null>();
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    const demande = demanderVerrou(`essai:${profil.id}:${id}`, setVerrou);
    return () => void enregistreur.vider().finally(demande.liberer);
  }, [profil.id, id, enregistreur]);

  useEffect(() => {
    if (verrou === 'attente') return;
    let annule = false;
    void (async () => {
      try {
        await enregistreur.vider();
        const communs = async () => {
          const [documents, modeles] = await Promise.all([listerDocuments(profil.id), lireModeles(profil.id)]);
          return { documents, modeles };
        };
        if (libre) {
          const feuilles = await chargerFeuillesLibres(profil.id, id);
          const suite = feuilles && { ...feuilles, ...(await communs()), verrou };
          if (!annule) setEssai(suite);
          return;
        }
        const lu = await chargerEssai(profil.id, id);
        if (annule) return;
        const depasse = lu?.tentative.echeance && Date.parse(lu.tentative.echeance) <= Date.now();
        if (lu && !lu.tentative.termineeLe && depasse && verrou === 'obtenu') await terminer(profil.id, enregistreur, id);
        if (annule) return;
        if (lu && (lu.tentative.termineeLe || depasse)) void naviguer(`/exercices/correction/${id}`, { replace: true });
        else {
          const autres = lu && (await communs());
          const syllabus = lu && autres && (await pageDuSyllabus(profil.id, lu.tentative, autres.documents));
          if (!annule) setEssai(lu && autres && { ...lu, ...autres, syllabus: syllabus ?? undefined, verrou });
        }
      } catch (cause) {
        if (!annule) setErreur(messageErreur(cause));
      }
    })();
    return () => {
      annule = true;
    };
  }, [verrou, profil.id, id, libre, enregistreur, naviguer]);

  if (erreur || essai === null) {
    return (
      <div className="plein-ecran">
        <h1>{erreur ? (libre ? "Ces feuilles n'ont pas pu être ouvertes" : "Cet exercice n'a pas pu être ouvert") : libre ? 'Feuilles introuvables' : 'Exercice introuvable'}</h1>
        <p>{erreur || (libre ? 'Elles ont été supprimées ou appartiennent à un autre profil.' : 'Il appartient peut-être à un autre profil.')}</p>
        <Link to={libre ? '/notes' : '/exercices'}>{libre ? 'Voir mes notes' : 'Voir les exercices'}</Link>
      </div>
    );
  }
  if (!essai) return <p className="plein-ecran" role="status">Ouverture du bureau…</p>;
  return <Espace key={essai.verrou} {...essai} lectureSeule={essai.verrou !== 'obtenu'} />;
}

type NomPanneau = 'outils' | 'documents' | 'raccourcis' | null;
type Demande = { type: 'valider' } | { type: 'elements'; ids: string[] } | { type: 'feuille'; id: string };
const ZOOMS = { min: 0.25, max: 2.5 };
/** Historique de la calculatrice : gardé tant que le site reste ouvert, jamais enregistré. */
const calculs = new Map<string, EtatCalculatrice>();
const borner = (zoom: number) => Math.round(Math.min(Math.max(zoom, ZOOMS.min), ZOOMS.max) * 100) / 100;

function Espace({ tentative: initiale, note: noteInitiale, travail, documents, syllabus, modeles: modelesLus, lectureSeule }: Ouvert & { lectureSeule: boolean }) {
  const { profil, preferences, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const [parametres] = useSearchParams();
  const [tentative, setTentative] = useState(initiale);
  const [note, setNote] = useState(noteInitiale);
  const [modeles, setModeles] = useState(modelesLus);
  const [vue, setVue] = useState(travail.vue);
  const [selection, setSelection] = useState<string[]>([]);
  const [outil, setOutil] = useState<Outil>();
  const [crayons, setCrayons] = useState<Record<'trait' | 'surligneur', Crayon>>({ trait: { epaisseur: 3, couleur: 'encre' }, surligneur: { epaisseur: 18, couleur: 'jaune' } });
  const [calcul, setCalcul] = useState(calculs.get(travail.id) ?? CALCULATRICE_VIDE);
  const [impression, setImpression] = useState(false);
  const [panneau, setPanneau] = useState<NomPanneau>(null);
  const [demande, setDemande] = useState<Demande>();
  const [signales, setSignales] = useState<ReadonlySet<string>>(new Set());
  const [annonce, setAnnonce] = useState('');
  const [erreurFin, setErreurFin] = useState('');
  const zone = useRef<HTMLDivElement>(null);
  const hauteurs = useRef(new Map<string, number>());
  const pressePapiers = useRef<ElementBureau[]>([]);
  const geste = useRef(0);
  const courant = useRef({ tentative, note, vue });
  courant.current = { tentative, note, vue };
  const clos = useRef(false);
  const exercice = tentative?.exercice;
  const mode = tentative?.mode;
  const examen = mode === 'examen';
  const annexes = exercice?.annexes ?? [];
  const calculatriceAutorisee = tentative?.calculatriceAutorisee !== false;
  const planAutorise = tentative?.planAutorise ?? true;
  const titre = tentative?.titre ?? titreNote(note!);

  const enregistrer = useCallback(
    (contenu: TravailBureau['contenu']) => {
      if (lectureSeule || clos.current) return;
      const le = new Date().toISOString();
      enregistreur.programmer({ type: 'mettre', magasin: 'travaux', valeur: { id: travail.id, contenu, vue: courant.current.vue } as { id: string } });
      if (courant.current.tentative) {
        const modifiee = { ...courant.current.tentative, modifieeLe: le };
        enregistreur.programmer({ type: 'mettre', magasin: 'tentatives', valeur: modifiee }, activiteEssai(modifiee));
      } else if (courant.current.note) {
        const modifiee = { ...courant.current.note, modifieLe: le };
        enregistreur.programmer({ type: 'mettre', magasin: 'notes', valeur: modifiee }, activiteFeuilles(modifiee));
      }
    },
    [enregistreur, lectureSeule, travail.id],
  );
  const historique = useHistorique(travail.contenu, enregistrer);
  const { valeur: contenu, changer, ajuster, lire } = historique;

  useEffect(() => {
    if (!lectureSeule) enregistreur.programmer(initiale ? activiteEssai(initiale) : activiteFeuilles(noteInitiale!));
  }, [initiale, noteInitiale, lectureSeule, enregistreur]);
  useEffect(() => {
    document.title = `${titre} · KOMPT'PAS`;
  }, [titre]);

  /* ---------- Vue ---------- */

  const changerVue = useCallback(
    (changements: Partial<VueBureau>) => {
      const fusion = { ...courant.current.vue, ...changements };
      const suivante = window.matchMedia?.('(max-width: 40rem)').matches ? uneSeuleFenetre(courant.current.vue, fusion) : fusion;
      // Sur téléphone, le panneau ouvert laisse aussi la place à la nouvelle fenêtre.
      if (suivante !== fusion) setPanneau(null);
      courant.current.vue = suivante;
      setVue(suivante);
      enregistrer(lire());
    },
    [enregistrer, lire],
  );
  const ajusterZoom = useCallback(() => {
    const cadre = zone.current;
    if (!cadre || cadre.clientWidth === 0) return;
    // Les marges comprennent la place laissée à l'énoncé.
    const { paddingLeft, paddingRight } = getComputedStyle(cadre);
    const marges = (parseFloat(paddingLeft) || 0) + (parseFloat(paddingRight) || 0);
    changerVue({ zoom: borner((cadre.clientWidth - marges) / LARGEUR_FEUILLE) });
  }, [changerVue]);

  // Reprise exacte : même feuille, même zoom, même endroit.
  const cible = parametres.get('element');
  useLayoutEffect(() => {
    const cadre = zone.current;
    if (!cadre) return;
    const neuf = initiale ? initiale.modifieeLe === initiale.commenceeLe : noteInitiale!.modifieLe === noteInitiale!.creeLe;
    if (neuf && cadre.clientWidth > 0 && cadre.clientWidth < LARGEUR_FEUILLE + 24) {
      ajusterZoom();
      // Sur petit écran, l'énoncé s'ouvre en petit pour laisser voir la feuille.
      if (initiale) changerVue({ enonce: { ...courant.current.vue.enonce, etat: 'compact' } });
    }
    if (cible && document.getElementById(`element-${cible}`)) {
      document.getElementById(`element-${cible}`)!.scrollIntoView({ block: 'center' });
      setSelection([cible]);
    } else cadre.scrollTo?.(travail.vue.defilement.x, travail.vue.defilement.y);
  }, []);

  const minuterie = useRef<number>(undefined);
  const surDefilement = () => {
    window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => {
      const cadre = zone.current;
      if (!cadre) return;
      const defilement = { x: Math.round(cadre.scrollLeft), y: Math.round(cadre.scrollTop) };
      const haut = cadre.getBoundingClientRect().top + 120;
      const visible = [...cadre.querySelectorAll<HTMLElement>('[data-cadre]')].findLast((f) => f.getBoundingClientRect().top <= haut)?.dataset.cadre;
      changerVue({ defilement, ...(courant.current.vue.mode === 'continue' && visible ? { feuilleId: visible } : {}) });
    }, 250);
  };
  useEffect(() => () => window.clearTimeout(minuterie.current), []);

  // Toutes les feuilles sont imprimées, à leur taille réelle, quelle que soit la vue du moment.
  useEffect(() => {
    const avant = () => flushSync(() => setImpression(true));
    const apres = () => setImpression(false);
    window.addEventListener('beforeprint', avant);
    window.addEventListener('afterprint', apres);
    return () => {
      window.removeEventListener('beforeprint', avant);
      window.removeEventListener('afterprint', apres);
    };
  }, []);

  // Gardé entre deux affichages : mouvement en attente et échelle du pincement en cours.
  const pincement = useRef({ enAttente: 1, echelle: 1 });
  // Ctrl + molette : le navigateur ne doit pas agrandir toute la page.
  useEffect(() => {
    const cadre = zone.current;
    // Les très petits mouvements s'additionnent jusqu'à faire au moins un pour cent.
    const p = pincement.current;
    const agrandir = (facteur: number) => {
      p.enAttente *= facteur;
      const zoom = borner(courant.current.vue.zoom * p.enAttente);
      if (zoom === courant.current.vue.zoom && Math.abs(p.enAttente - 1) < 0.05) return;
      p.enAttente = 1;
      changerVue({ zoom });
    };
    const surMolette = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      agrandir(facteurMolette(e.deltaY, e.deltaMode));
    };
    // Safari sur Mac annonce le pincement du pavé tactile par ses propres événements.
    const surPincement = (e: Event) => {
      if (navigator.maxTouchPoints > 0) return;
      e.preventDefault();
      const { scale } = e as Event & { scale: number };
      if (e.type === 'gesturechange') agrandir(scale / p.echelle);
      p.echelle = scale;
    };
    cadre?.addEventListener('wheel', surMolette, { passive: false });
    cadre?.addEventListener('gesturestart', surPincement, { passive: false });
    cadre?.addEventListener('gesturechange', surPincement, { passive: false });
    return () => {
      cadre?.removeEventListener('wheel', surMolette);
      cadre?.removeEventListener('gesturestart', surPincement);
      cadre?.removeEventListener('gesturechange', surPincement);
    };
  }, [changerVue]);

  const allerA = (feuilleId: string) => {
    changerVue({ feuilleId });
    if (vue.mode === 'continue') requestAnimationFrame(() => zone.current?.querySelector(`[data-cadre="${feuilleId}"]`)?.scrollIntoView({ block: 'start' }));
  };
  const feuilleActive = contenu.feuilles.find((f) => f.id === vue.feuilleId) ?? contenu.feuilles[0]!;
  const rang = contenu.feuilles.indexOf(feuilleActive);

  /* ---------- Contenu ---------- */

  const montrer = (id: string | undefined) => {
    setSelection(id ? [id] : []);
    if (!id) return;
    const feuilleId = lire().elements.find((e) => e.id === id)?.feuilleId;
    if (feuilleId && feuilleId !== courant.current.vue.feuilleId) changerVue({ feuilleId });
    requestAnimationFrame(() => {
      const noeud = document.getElementById(`element-${id}`);
      noeud?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      noeud?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
    });
  };
  const creer = (creation: Creation, nombre = 1, modele?: ModeleJournal) => {
    setOutil(undefined);
    changer((c) => {
      let suite = c;
      for (let i = 0; i < nombre; i++) suite = ajouter(suite, creerElement(creation, feuilleActive.id, modele), hauteurs.current);
      return suite;
    });
    montrer(lire().elements.at(-nombre)?.id);
    setAnnonce(nombre > 1 ? `${nombre} comptes en T ajoutés` : 'Élément ajouté');
  };
  const elementsDe = (ids: readonly string[]) => lire().elements.filter((e) => ids.includes(e.id));
  const copier = (ids: readonly string[]) => {
    const copies = elementsDe(ids).filter((e) => e.type !== 'reponses');
    if (copies.length === 0) return;
    pressePapiers.current = copies;
    setAnnonce(copies.length > 1 ? `${copies.length} éléments copiés` : 'Élément copié');
  };
  const poser = (sources: ElementBureau[], feuilleId?: string) => {
    if (sources.length === 0) return;
    changer((c) => collerGroupe(c, sources, feuilleId, hauteurs.current));
    const nouveaux = lire().elements.slice(-sources.length);
    if (nouveaux.length === 1 && nouveaux[0]!.type !== 'dessin') montrer(nouveaux[0]!.id);
    else {
      setOutil('selection');
      setSelection(nouveaux.map((e) => e.id));
    }
  };
  const effacer = (ids: readonly string[]) => {
    changer((c) => supprimerElements(c, ids));
    setSelection([]);
    setAnnonce('Suppression faite. Tu peux annuler.');
  };
  const demanderEffacement = (ids: readonly string[]) => {
    const vises = elementsDe(ids);
    if (vises.length === 0) return;
    if (vises.some(contientTravail)) setDemande({ type: 'elements', ids: [...ids] });
    else effacer(ids);
  };
  /** Tous les mouvements d'un même geste s'annulent ensemble. */
  const cleGeste = (suite: boolean) => `geste${suite ? geste.current : ++geste.current}`;
  const effacerFeuille = (id: string) => {
    changer((c) => supprimerFeuille(c, id));
    changerVue({ feuilleId: lire().feuilles[Math.max(0, rang - 1)]!.id });
  };

  const actions: ActionsFeuilles = {
    modifier: (id, changements, cle) => {
      setSignales((avant) => (avant.has(id) ? new Set([...avant].filter((s) => s !== id)) : avant));
      changer((c) => modifier(c, id, changements), cle);
    },
    dupliquer: (ids) => poser(elementsDe(ids).filter((e) => e.type !== 'reponses')),
    supprimer: demanderEffacement,
    transferer: (ids, feuilleId) => changer((c) => ({ ...c, elements: c.elements.map((e) => (ids.includes(e.id) ? { ...e, feuilleId } : e)) })),
    garderModele: (nom, journal) => {
      const suite = [...modeles, modeleDepuis(journal, nom)];
      setModeles(suite);
      enregistrerModeles(enregistreur, suite);
    },
    dessiner: (dessin) => changer((c) => ajouter(c, dessin, hauteurs.current)),
    gommer: (ids, suite) => changer((c) => supprimerElements(c, ids), cleGeste(suite)),
    deplacer: (ids, dx, dy, suite) => changer((c) => deplacerElements(c, ids, dx, dy), cleGeste(suite)),
    redimensionner: (id, largeur, hauteur, suite) => changer((c) => modifier(c, id, { largeur, hauteur }), cleGeste(suite)),
    defiler: (dx, dy) => zone.current?.scrollBy(dx, dy),
    surHauteur: (id, hauteur) => {
      const avant = hauteurs.current.get(id);
      hauteurs.current.set(id, hauteur);
      if (avant !== undefined && hauteur > avant) ajuster((c) => repousser(c, id, avant, hauteur, hauteurs.current));
    },
    papier: (id, papier) => changer((c) => ({ ...c, feuilles: c.feuilles.map((f) => (f.id === id ? { ...f, papier } : f)) })),
    dupliquerFeuille: (id) => changer((c) => dupliquerFeuille(c, id)),
    deplacerFeuille: (id, decalage) => changer((c) => deplacerFeuille(c, id, decalage)),
    supprimerFeuille: (id) => (lire().elements.some((e) => e.feuilleId === id && (e.type === 'dessin' || contientTravail(e))) ? setDemande({ type: 'feuille', id }) : effacerFeuille(id)),
  };
  const nouvellePage = () => {
    const feuille = nouvelleFeuille(feuilleActive.papier);
    changer((c) => ({ ...c, feuilles: [...c.feuilles, feuille] }));
    allerA(feuille.id);
  };

  /* ---------- Outils ---------- */

  const prendre = (voulu: Outil) => {
    const suivant = outil === voulu ? undefined : voulu;
    setOutil(suivant);
    if (suivant !== 'selection') setSelection([]);
    setAnnonce(suivant ? `${OUTILS_MAIN.find(([o]) => o === suivant)![1]} en main` : 'Outil posé');
  };
  /** Une fenêtre s'ouvre à droite, pour ne pas cacher l'énoncé. */
  const aDroite = (y: number, largeur = 416) => ({ ouverte: true, x: Math.max(0, (zone.current?.clientWidth ?? 0) - largeur - 64), y });
  const basculerCalculatrice = () => {
    if (!calculatriceAutorisee) return setAnnonce("La calculatrice n'est pas autorisée pour cet examen.");
    const { calculatrice } = courant.current.vue;
    changerVue({ calculatrice: calculatrice?.ouverte ? { ...calculatrice, ouverte: false } : { ...(calculatrice ?? aDroite(24, 288)), ouverte: true, reduite: false } });
  };
  const changerCalcul = (etat: EtatCalculatrice) => {
    calculs.set(travail.id, etat);
    setCalcul(etat);
  };
  const placerResultat = (texte: string) => {
    changer((c) => ajouter(c, { ...creerElement('texte', feuilleActive.id), largeur: 160, texte } as ElementBureau, hauteurs.current));
    setSelection([lire().elements.at(-1)!.id]);
    setAnnonce('Résultat placé sur la feuille, dans une zone de texte.');
  };
  const choisirRapide = (choix: OutilRapide) => {
    if (choix === 'calculatrice') basculerCalculatrice();
    else if (choix === 'compteT' || choix === 'fiche' || choix === 'journal' || choix === 'bilanSimple' || choix === 'texte') creer(choix);
    else prendre(choix);
  };
  const ouvrirDoc = (cle: string, page?: number) => {
    const ouverts = courant.current.vue.documents ?? [];
    const decalage = 28 * ouverts.filter((d) => d.ouverte).length;
    const suite = ouvrirDocument(ouverts, cle, { x: Math.max(0, aDroite(0, 460).x - decalage), y: 16 + decalage });
    changerVue({ documents: page ? suite.map((d) => (d.cle === cle ? { ...d, page, defilement: 0 } : d)) : suite });
  };
  const toutSelectionner = () => {
    const ids = lire().elements.filter((e) => e.feuilleId === feuilleActive.id).map((e) => e.id);
    if (ids.length === 0) return;
    setOutil('selection');
    setSelection(ids);
    setAnnonce(`${ids.length} ${ids.length > 1 ? 'éléments sélectionnés' : 'élément sélectionné'}`);
  };
  const lettre = (action: ActionLettre) => {
    if (action === 'aide') return setPanneau(panneau === 'raccourcis' ? null : 'raccourcis');
    if (action === 'enonce') return exercice && enonce(vue.enonce.etat === 'ferme' ? 'agrandi' : 'ferme');
    if (lectureSeule) return;
    if (action === 'outils') setPanneau(panneau === 'outils' ? null : 'outils');
    else if (action === 'nouvelleFeuille') nouvellePage();
    else choisirRapide(action);
  };

  /* ---------- Fin de l'essai ---------- */

  const finir = useCallback(async () => {
    if (!initiale) return;
    enregistrer(lire());
    // Plus aucune écriture : l'essai terminé ne doit pas redevenir « en cours ».
    clos.current = true;
    try {
      await terminer(profil.id, enregistreur, initiale.id);
    } catch (cause) {
      clos.current = false;
      throw cause;
    }
    void naviguer(`/exercices/correction/${initiale.id}`, { replace: true });
  }, [enregistrer, lire, profil.id, enregistreur, initiale, naviguer]);
  const tempsEcoule = useCallback(() => {
    if (!lectureSeule) finir().catch((cause) => setErreurFin(messageErreur(cause)));
  }, [finir, lectureSeule]);

  const noterAide = (type: TypeAide, cle?: string) => {
    if (!courant.current.tentative) return;
    const suivante = { ...courant.current.tentative, aides: [...courant.current.tentative.aides, { type, ...(cle ? { cle } : {}), le: new Date().toISOString() }] };
    courant.current.tentative = suivante;
    setTentative(suivante);
    enregistrer(lire());
  };

  /* ---------- Clavier ---------- */

  const surTouche = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const cibleTouche = e.target as HTMLElement;
    const ecrit = cibleTouche.matches?.('input, textarea, select') ?? false;
    const touche = e.key.toLowerCase();
    if (e.key === 'F2' || (touche === 'k' && !e.altKey && toucheCommande(e))) {
      e.preventDefault();
      if (!lectureSeule) basculerCalculatrice();
      return;
    }
    if (e.altKey && !e.ctrlKey && (e.key === 'PageUp' || e.key === 'PageDown')) {
      e.preventDefault();
      const voisine = contenu.feuilles[rang + (e.key === 'PageUp' ? -1 : 1)];
      if (voisine) allerA(voisine.id);
      return;
    }
    // AltGr s'annonce comme Ctrl + Alt : il sert à écrire, pas à commander.
    if (e.altKey) return;
    if (e.ctrlKey || e.metaKey) {
      if (!toucheCommande(e)) return;
      if (touche === 's') {
        e.preventDefault();
        void enregistreur.vider();
      } else if (!lectureSeule && (touche === 'z' || touche === 'y')) {
        // Dans la calculatrice, le titre ou une recherche, le champ garde sa propre annulation.
        if (ecrit && !cibleTouche.closest('.feuille')) return;
        e.preventDefault();
        if (touche === 'y' || e.shiftKey) historique.retablir();
        else historique.annuler();
      } else if (!ecrit && !lectureSeule && touche === 'a') {
        e.preventDefault();
        toutSelectionner();
      } else if (!ecrit && !lectureSeule && ['c', 'x', 'v'].includes(touche)) {
        // Du texte surligné dans l'énoncé ou un document se copie normalement.
        if (touche !== 'v' && (selection.length === 0 || !window.getSelection()?.isCollapsed)) return;
        e.preventDefault();
        if (touche !== 'v') copier(selection);
        if (touche === 'x') demanderEffacement(selection);
        if (touche === 'v') poser(pressePapiers.current, feuilleActive.id);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (panneau) setPanneau(null);
      else if (outil && selection.length === 0) prendre(outil);
      else {
        setSelection([]);
        if (ecrit) cibleTouche.blur();
      }
    } else if (!ecrit && !lectureSeule && selection.length > 0 && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      demanderEffacement(selection);
    } else if (!ecrit && (e.key === '+' || e.key === '-')) {
      changerVue({ zoom: borner(vue.zoom * (e.key === '+' ? 1.1 : 1 / 1.1)) });
    } else if (!ecrit && !lectureSeule && outil === 'selection' && selection.length > 0 && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const pas = e.shiftKey ? 1 : 10;
      const [dx, dy] = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key] ?? [0, 0];
      changer((c) => deplacerElements(c, selection, dx!, dy!), 'fleches');
    } else if (!ecrit && !e.repeat && preferences.raccourcisLettres && Object.hasOwn(LETTRES, touche)) {
      e.preventDefault();
      lettre(LETTRES[touche]![0]);
    }
  };
  const touche = useRef(surTouche);
  touche.current = surTouche;
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => touche.current(e);
    window.addEventListener('keydown', ecouter);
    return () => window.removeEventListener('keydown', ecouter);
  }, []);

  /* ---------- Affichage ---------- */

  const enonce = (etat: EtatEnonce) => changerVue({ enonce: { ...vue.enonce, etat } });
  const zoomEnonce = vue.enonce.zoom ?? 1;
  const crayon = crayons[outil === 'surligneur' ? 'surligneur' : 'trait'];
  const choisis = contenu.elements.filter((e) => selection.includes(e.id));
  const dessin = choisis.length === 1 && choisis[0]!.type === 'dessin' ? (choisis[0] as Dessin) : undefined;
  const ctrl = estMac() ? 'Cmd' : 'Ctrl';
  const aCote = !!exercice && (vue.enonce.etat === 'agrandi' || vue.enonce.etat === 'compact') && vue.enonce.x < 60;
  return (
    <div className="bureau">
      <header className="bureau-barre">
        <Link className="bouton-icone" to={exercice ? `/exercices/fiche/${encodeURIComponent(exercice.id)}` : '/notes'} aria-label="Quitter le bureau, ton travail est enregistré" title="Quitter">
          <Icone nom="reduire" />
        </Link>
        <div className="bureau-titre">
          {tentative ? (
            <>
              <h1>{tentative.titre}</h1>
              <p>{NOMS_MODES[tentative.mode]}</p>
            </>
          ) : (
            <>
              <h1 className="visuellement-cache">{titre}</h1>
              <input
                type="text"
                aria-label="Titre des feuilles"
                placeholder="Feuilles sans titre"
                maxLength={200}
                readOnly={lectureSeule}
                value={note!.titre}
                onChange={(e) => {
                  const suivante = { ...note!, titre: e.target.value };
                  courant.current.note = suivante;
                  setNote(suivante);
                  enregistrer(lire());
                }}
              />
            </>
          )}
        </div>
        {tentative?.echeance && <Chrono echeance={tentative.echeance} fin={tempsEcoule} />}
        <EtatEnregistrement />
        <div className="bureau-actions">
          <button className="bouton-icone" aria-label="Annuler" title={`Annuler (${ctrl}+Z)`} disabled={!historique.annulable || lectureSeule} onClick={historique.annuler}>
            <Icone nom="annuler" />
          </button>
          <button className="bouton-icone" aria-label="Rétablir" title={`Rétablir (${estMac() ? 'Cmd+Maj+Z' : 'Ctrl+Y'})`} disabled={!historique.retablissable || lectureSeule} onClick={historique.retablir}>
            <Icone nom="retablir" />
          </button>
          {exercice && (
            <button className="bouton" aria-pressed={vue.enonce.etat !== 'ferme'} onClick={() => enonce(vue.enonce.etat === 'ferme' ? 'agrandi' : 'ferme')}>
              Énoncé
            </button>
          )}
          {(!examen || annexes.length > 0) && (
            <button className="bouton" aria-expanded={panneau === 'documents'} onClick={() => setPanneau(panneau === 'documents' ? null : 'documents')}>
              Documents
            </button>
          )}
          {tentative && !examen && (
            <button className="bouton" aria-pressed={vue.aide.ouverte} onClick={() => changerVue({ aide: vue.aide.ouverte ? { ...vue.aide, ouverte: false } : aDroite(12) })}>
              {mode === 'apprentissage' ? 'Vérifier et aide' : 'Aide'}
            </button>
          )}
          <button className="bouton" aria-expanded={panneau === 'outils'} disabled={lectureSeule} onClick={() => setPanneau(panneau === 'outils' ? null : 'outils')}>
            Outils
          </button>
          {tentative && (
            <button className="bouton principal" disabled={lectureSeule} onClick={() => setDemande({ type: 'valider' })}>
              {examen ? "Terminer l'examen" : "Valider l'exercice"}
            </button>
          )}
        </div>
      </header>

      <div className="bureau-corps">
        {(lectureSeule || erreurFin) && (
          <div className="bureau-message">
            {lectureSeule && <Message type="attention">Ce travail est ouvert dans un autre onglet. Tu peux le lire ici ; il deviendra modifiable quand tu fermeras l'autre onglet.</Message>}
            {erreurFin && (
              <Message type="erreur">
                {erreurFin}{' '}
                <button className="bouton-lien" onClick={tempsEcoule}>
                  Réessayer
                </button>
              </Message>
            )}
          </div>
        )}
        <main ref={zone} className={`bureau-zone${aCote ? ' avec-enonce' : ''}${vue.zoom < 0.5 ? ' ensemble' : ''}`} aria-label="Feuilles de travail" onScroll={surDefilement}>
          <Feuilles
            feuilles={vue.mode === 'page' && !impression ? [feuilleActive] : contenu.feuilles}
            contenu={contenu}
            zoom={impression ? 1 : vue.zoom}
            questions={exercice?.resolution.questions ?? []}
            equilibre={!examen}
            selection={selection}
            selectionner={setSelection}
            outil={outil}
            crayon={crayon}
            actions={lectureSeule ? undefined : actions}
            signales={signales}
          />
        </main>
        <div id={PLACE_BARRE} className="bureau-contexte">
          {!lectureSeule && (choisis.length > 1 || dessin) ? (
            <div className="element-barre" role="toolbar" aria-label="Actions : sélection">
              <strong>{dessin ? 'Dessin' : `${choisis.length} éléments`}</strong>
              {dessin && (
                <ReglagesCrayon
                  crayon={{ epaisseur: dessin.epaisseur, couleur: dessin.couleur }}
                  surligneur={dessin.forme === 'surligneur'}
                  changer={(suite) => changer((c) => modifier(c, dessin.id, suite))}
                />
              )}
              <button onClick={() => copier(selection)}>Copier</button>
              <button onClick={() => actions.dupliquer(selection)}>Dupliquer</button>
              {contenu.feuilles.length > 1 && (
                <select aria-label="Déplacer vers une autre feuille" value={choisis[0]!.feuilleId} onChange={(e) => actions.transferer(selection, e.target.value)}>
                  {contenu.feuilles.map((f, i) => (
                    <option key={f.id} value={f.id}>
                      Feuille {i + 1}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => demanderEffacement(selection)}>
                <Icone nom="corbeille" /> Supprimer
              </button>
            </div>
          ) : (
            outil &&
            choisis.length === 0 && (
              <div className="element-barre" role="toolbar" aria-label="Outil en main">
                <strong>{OUTILS_MAIN.find(([o]) => o === outil)![1]}</strong>
                {estForme(outil) && <ReglagesCrayon crayon={crayon} surligneur={outil === 'surligneur'} changer={(suite) => setCrayons({ ...crayons, [outil === 'surligneur' ? 'surligneur' : 'trait']: suite })} />}
                <button onClick={() => prendre(outil)}>Poser l'outil</button>
              </div>
            )
          )}
        </div>
        {!lectureSeule && (
          <BarreRapide
            outils={preferences.outilsRapides.filter((o) => o !== 'calculatrice' || calculatriceAutorisee)}
            actif={outil}
            choisir={choisirRapide}
          />
        )}

        {exercice && vue.enonce.etat !== 'ferme' && (
          <Fenetre
            titre="Énoncé"
            className={`enonce ${vue.enonce.etat}`}
            x={vue.enonce.etat === 'plein' ? 0 : vue.enonce.x}
            y={vue.enonce.etat === 'plein' ? 0 : vue.enonce.y}
            deplacer={(x, y) => vue.enonce.etat !== 'plein' && changerVue({ enonce: { ...vue.enonce, x, y } })}
            fermer={() => enonce('ferme')}
            commandes={
              <>
                {(['compact', 'agrandi', 'plein'] as const).map((etat) => (
                  <button key={etat} className="bouton-lien" aria-pressed={vue.enonce.etat === etat} onClick={() => enonce(etat)}>
                    {{ compact: 'Petit', agrandi: 'Moyen', plein: 'Grand' }[etat]}
                  </button>
                ))}
                <button className="bouton-lien" aria-label="Réduire le texte de l'énoncé" disabled={zoomEnonce <= 0.8} onClick={() => changerVue({ enonce: { ...vue.enonce, zoom: zoomEnonce - 0.1 } })}>
                  A−
                </button>
                <button className="bouton-lien" aria-label="Agrandir le texte de l'énoncé" disabled={zoomEnonce >= 1.8} onClick={() => changerVue({ enonce: { ...vue.enonce, zoom: zoomEnonce + 0.1 } })}>
                  A+
                </button>
              </>
            }
          >
            <div className="enonce-texte" style={{ zoom: zoomEnonce }}>
              <Blocs blocs={exercice.enonce} sources={new Map()} />
              {exercice.remarque && <p className="remarque">Remarque de KOMPT'PAS : {exercice.remarque}</p>}
              {annexes.length > 0 && (
                <ul className="enonce-annexes" aria-label="Annexes">
                  {annexes.map((a) => (
                    <li key={a.id}>
                      <span>{a.titre}</span>
                      <button className="bouton" aria-label={`Ouvrir sur le bureau : ${a.titre}`} onClick={() => ouvrirDoc(cleAnnexe(a.id))}>
                        Ouvrir sur le bureau
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Fenetre>
        )}
        <FenetresDocuments ouverts={vue.documents ?? []} annexes={annexes} importes={examen ? [] : documents} changer={(suite) => changerVue({ documents: suite })} />
        {vue.calculatrice?.ouverte && calculatriceAutorisee && (
          <Fenetre
            titre="Calculatrice"
            className="calculatrice-flottante"
            x={vue.calculatrice.x}
            y={vue.calculatrice.y}
            deplacer={(x, y) => changerVue({ calculatrice: { ...vue.calculatrice!, x, y } })}
            reduite={vue.calculatrice.reduite}
            reduire={() => changerVue({ calculatrice: { ...vue.calculatrice!, reduite: !vue.calculatrice!.reduite } })}
            fermer={basculerCalculatrice}
          >
            <Calculatrice etat={calcul} changer={changerCalcul} inserer={lectureSeule ? undefined : placerResultat} />
          </Fenetre>
        )}
        {vue.plan.ouverte && planAutorise && (
          <Fenetre titre="Plan comptable" className="plan-flottant" x={vue.plan.x} y={vue.plan.y} deplacer={(x, y) => changerVue({ plan: { ouverte: true, x, y } })} fermer={() => changerVue({ plan: { ...vue.plan, ouverte: false } })}>
            <PlanDuBureau />
          </Fenetre>
        )}
        {tentative && vue.aide.ouverte && !examen && (
          <Fenetre titre={mode === 'apprentissage' ? 'Vérifier et aide' : 'Aide'} className="aide-flottante" x={vue.aide.x} y={vue.aide.y} deplacer={(x, y) => changerVue({ aide: { ouverte: true, x, y } })} fermer={() => changerVue({ aide: { ...vue.aide, ouverte: false } })}>
            <AideBureau tentative={tentative} lireContenu={lire} noterAide={noterAide} signaler={(ids) => setSignales(new Set(ids))} />
          </Fenetre>
        )}
        {panneau === 'outils' && (
          <Outils
            fermer={() => setPanneau(null)}
            outil={outil}
            prendre={prendre}
            creer={creer}
            modeles={modeles}
            retirerModele={(id) => {
              const suite = modeles.filter((m) => m.id !== id);
              setModeles(suite);
              enregistrerModeles(enregistreur, suite);
            }}
            reponses={!!exercice && exercice.resolution.questions.length > 0 && !contenu.elements.some((e) => e.type === 'reponses')}
            nouvellePage={nouvellePage}
            aligner={() => changer((c) => alignerComptes(c, feuilleActive.id, hauteurs.current))}
            fiches={() => {
              const avant = lire().elements.length;
              changer((c) => fichesDepuisComptes(c, hauteurs.current));
              const premiere = lire().elements[avant];
              if (premiere) montrer(premiere.id);
              setAnnonce(premiere ? 'Fiches préparées sur une nouvelle feuille' : 'Aucun nouveau compte en T nommé à reprendre');
            }}
            imprimer={() => window.print()}
            raccourcis={() => setPanneau('raccourcis')}
            calculatrice={calculatriceAutorisee ? basculerCalculatrice : undefined}
            plan={planAutorise ? () => changerVue({ plan: aDroite(56) }) : undefined}
          />
        )}
        {panneau === 'documents' && (
          <PanneauDocuments
            fermer={() => setPanneau(null)}
            annexes={annexes}
            importes={documents}
            syllabus={syllabus}
            ouvrir={ouvrirDoc}
            ouvertes={new Set((vue.documents ?? []).filter((d) => d.ouverte).map((d) => d.cle))}
            examen={examen}
          />
        )}
        {panneau === 'raccourcis' && (
          <Panneau titre="Raccourcis clavier" fermer={() => setPanneau(null)}>
            <ListeRaccourcis lettres={preferences.raccourcisLettres} />
          </Panneau>
        )}
      </div>

      <footer className="bureau-pied">
        <div role="group" aria-label="Feuilles">
          <button className="bouton-icone" aria-label="Feuille précédente" disabled={rang === 0} onClick={() => allerA(contenu.feuilles[rang - 1]!.id)}>
            <Icone nom="reduire" />
          </button>
          <select aria-label="Aller à la feuille" value={feuilleActive.id} onChange={(e) => allerA(e.target.value)}>
            {contenu.feuilles.map((f, i) => (
              <option key={f.id} value={f.id}>
                Feuille {i + 1} sur {contenu.feuilles.length}
              </option>
            ))}
          </select>
          <button className="bouton-icone" aria-label="Feuille suivante" disabled={rang === contenu.feuilles.length - 1} onClick={() => allerA(contenu.feuilles[rang + 1]!.id)}>
            <Icone nom="agrandir" />
          </button>
          <button className="bouton-lien" disabled={lectureSeule} onClick={nouvellePage}>
            Ajouter une feuille
          </button>
        </div>
        <select aria-label="Présentation des feuilles" value={vue.mode} onChange={(e) => changerVue({ mode: e.target.value as VueBureau['mode'] })}>
          <option value="continue">Vue continue</option>
          <option value="page">Page par page</option>
        </select>
        <div role="group" aria-label="Zoom">
          <button className="bouton-icone" aria-label="Réduire le zoom" onClick={() => changerVue({ zoom: borner(vue.zoom - 0.1) })}>
            <Icone nom="moins" />
          </button>
          <span className="bureau-zoom">{Math.round(vue.zoom * 100)} %</span>
          <button className="bouton-icone" aria-label="Augmenter le zoom" onClick={() => changerVue({ zoom: borner(vue.zoom + 0.1) })}>
            <Icone nom="plus" />
          </button>
          <button className="bouton-lien" onClick={ajusterZoom}>
            Ajuster à l'écran
          </button>
          <button className="bouton-lien" onClick={() => changerVue({ zoom: 0.3, mode: 'continue' })}>
            Vue d'ensemble
          </button>
        </div>
      </footer>
      <p className="visuellement-cache" role="status">
        {annonce}
      </p>

      {demande?.type === 'valider' && (
        <Confirmation titre={examen ? "Terminer l'examen ?" : "Valider l'exercice ?"} action={examen ? "Terminer l'examen" : "Valider l'exercice"} fermer={() => setDemande(undefined)} confirmer={finir}>
          <p>Ton travail sera corrigé et cet essai ne sera plus modifiable. Il restera dans ton historique.</p>
          {!contenu.elements.some((e) => !e.brouillon && e.type !== 'texte' && contientTravail(e)) && (
            <Message type="attention">Tu n'as encore rien rempli à corriger. Aucune erreur ne sera comptée. Pour continuer plus tard, ferme simplement l'exercice : ton travail est déjà enregistré.</Message>
          )}
          <NonCorriges elements={contenu.elements} />
        </Confirmation>
      )}
      {(demande?.type === 'elements' || demande?.type === 'feuille') && (
        <Confirmation
          titre={demande.type === 'feuille' ? 'Supprimer cette feuille ?' : demande.ids.length > 1 ? `Supprimer ces ${demande.ids.length} éléments ?` : 'Supprimer cet élément ?'}
          action="Supprimer"
          fermer={() => setDemande(undefined)}
          confirmer={async () => (demande.type === 'elements' ? effacer(demande.ids) : effacerFeuille(demande.id))}
        >
          <p>Ta sélection contient du travail. Tu pourras encore utiliser « Annuler » tant que ce bureau reste ouvert.</p>
        </Confirmation>
      )}
    </div>
  );
}

/** Avant de valider, rappelle ce qui ne sera pas corrigé. */
function NonCorriges({ elements }: { elements: ElementBureau[] }) {
  const ignores = elements.filter((e) => contientTravail(e) && (e.brouillon || e.type === 'texte'));
  const dessins = elements.some((e) => e.type === 'dessin');
  if (ignores.length === 0 && !dessins) return null;
  return (
    <Message type="attention">
      <p>Ces éléments sont conservés, mais ne seront pas corrigés :</p>
      <ul className="cours-liste">
        {ignores.map((e) => (
          <li key={e.id}>
            {NOMS[e.type]}
            {e.brouillon && ' (brouillon)'}
          </li>
        ))}
        {dessins && <li>Tes dessins et tes traits</li>}
      </ul>
    </Message>
  );
}

function PlanDuBureau() {
  const { profil } = useProfil();
  const { valeur } = useDonnees(() => chargerCatalogue(profil.id), [profil.id]);
  return <PlanComptable comptesDeCours={valeur?.comptes ?? []} />;
}

function Chrono({ echeance, fin }: { echeance: string; fin: () => void }) {
  const [reste, setReste] = useState(() => Date.parse(echeance) - Date.now());
  const fini = useRef(false);
  useEffect(() => {
    const battre = () => {
      const suite = Date.parse(echeance) - Date.now();
      setReste(suite);
      if (suite <= 0 && !fini.current) {
        fini.current = true;
        fin();
      }
    };
    const minuterie = window.setInterval(battre, 1000);
    return () => window.clearInterval(minuterie);
  }, [echeance, fin]);
  const secondes = Math.max(0, Math.ceil(reste / 1000));
  const minutes = Math.floor(secondes / 60);
  return (
    <p className={`chrono${secondes <= 300 ? ' bientot' : ''}`} role="timer" aria-label="Temps restant">
      {secondes > 300 ? `${Math.ceil(secondes / 60)} min` : `${minutes}:${String(secondes % 60).padStart(2, '0')}`}
      <span className="chrono-mot"> restantes</span>
    </p>
  );
}
