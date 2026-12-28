import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { chargerCatalogue } from '../../coordination/cours';
import { lireContenuDocument, lireDocument, lireTexteDocument, modifierDocument } from '../../coordination/documents';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import { trierPlan } from '../../documents/analyse';
import type { Activite, DocumentImporte, EntreePlan } from '../../donnees/modeles';
import { normaliser } from '../../metier/recherche';
import { Icone } from '../composants/Icone';
import { Message } from '../composants/Message';
import { ChampPage, PagePdf, usePdf } from '../composants/PagePdf';
import { messageErreur } from '../texte';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export function Lecteur() {
  const { id = '' } = useParams();
  const { profil } = useProfil();
  const { etat, valeur } = useDonnees(async () => {
    const [document, contenu, textes, catalogue] = await Promise.all([
      lireDocument(profil.id, id),
      lireContenuDocument(profil.id, id),
      lireTexteDocument(profil.id, id),
      chargerCatalogue(profil.id),
    ]);
    if (!document || !contenu) return null;
    const syllabus = [...catalogue.sources.values()].filter((source) => source.type === 'syllabus');
    return { document, contenu, textes, syllabus };
  }, [profil.id, id]);
  if (etat.statut === 'erreur') return <Message type="erreur">Ce document n'a pas pu être lu. Recharge la page.</Message>;
  if (valeur === undefined) return <p role="status">Ouverture du document…</p>;
  if (valeur === null) {
    return (
      <div className="entete-page">
        <h1>Document introuvable</h1>
        <p>Il a été supprimé ou appartient à un autre profil.</p>
        <p>
          <Link to="/cours/documents">Voir mes documents</Link>
        </p>
      </div>
    );
  }
  return <Lecture key={id} {...valeur} />;
}

interface Props {
  document: DocumentImporte;
  contenu: Blob;
  textes: string[];
  syllabus: { id: string; titre: string; empreinte?: string }[];
}

function Lecture({ document: initial, contenu, textes, syllabus }: Props) {
  const { profil, enregistreur } = useProfil();
  const idChamp = useId();
  const [document, setDocument] = useState(initial);
  const [parametres, setParametres] = useSearchParams();
  const { pdf, erreur: erreurPdf } = usePdf(contenu);
  const [erreur, setErreur] = useState('');
  const [zoom, setZoom] = useState(1);
  const [annotations, setAnnotations] = useState(true);
  const demandee = Number(parametres.get('page')) || initial.dernierePage || 1;
  const page = Math.min(Math.max(1, Math.trunc(demandee)), document.nbPages);
  const aller = (numero: number) => setParametres({ page: String(Math.min(Math.max(1, numero), document.nbPages)) }, { replace: true });

  useEffect(() => {
    // La page lue est un simple confort : un échec ne doit pas gêner la lecture.
    void modifierDocument(profil.id, initial.id, { dernierePage: page }).catch(() => {});
    const activite: Activite = {
      id: 'activite',
      type: 'cours',
      cibleId: initial.id,
      titre: `${document.nom}, page ${page}`,
      chemin: `/cours/documents/${initial.id}?page=${page}`,
      le: new Date().toISOString(),
    };
    enregistreur.programmer({ type: 'mettre', magasin: 'parametres', valeur: activite });
  }, [page, document.nom, initial.id, profil.id, enregistreur]);

  const enregistrer = async (changements: Partial<DocumentImporte>) => {
    try {
      const modifie = await modifierDocument(profil.id, document.id, changements);
      if (!modifie) throw new Error('Ce document a été supprimé dans un autre onglet.');
      setDocument(modifie);
      setErreur('');
      return true;
    } catch (cause) {
      setErreur(messageErreur(cause));
      return false;
    }
  };

  const sourceDetectee = syllabus.find((source) => source.empreinte === document.empreinte)?.id;
  const rangZoom = ZOOMS.indexOf(zoom);
  return (
    <div className="lecteur">
      <div className="entete-page">
        <p className="discret">
          <Link to="/cours">Mes cours</Link> › <Link to="/cours/documents">Mes documents</Link>
        </p>
        <h1>{document.nom}</h1>
        {document.pagesSansTexte.length > 0 && (
          <p className="discret">
            Analyse partielle : le texte n'a pas pu être lu sur {document.pagesSansTexte.length > 1 ? 'les pages' : 'la page'}{' '}
            {document.pagesSansTexte.slice(0, 20).join(', ')}
            {document.pagesSansTexte.length > 20 && '…'}. Tu peux quand même les consulter.
          </p>
        )}
      </div>
      {(erreur || erreurPdf) && <Message type="erreur">{erreur || erreurPdf}</Message>}

      <div className="lecteur-corps">
        <div className="lecteur-cote">
          <Recherche textes={textes} aller={aller} />
          <Plan document={document} page={page} aller={aller} enregistrer={enregistrer} />
          {syllabus.length > 0 && (
            <div className="champ">
              <label htmlFor={`${idChamp}-source`}>Cours correspondant</label>
              <select
                id={`${idChamp}-source`}
                value={document.sourceId === undefined ? (sourceDetectee ?? '') : (document.sourceId ?? '')}
                onChange={(e) => void enregistrer({ sourceId: e.target.value || null })}
              >
                <option value="">Aucun</option>
                {syllabus.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.titre}
                  </option>
                ))}
              </select>
              <span className="aide-champ">Les références de pages du cours ouvriront ce document.</span>
            </div>
          )}
        </div>

        <div className="lecteur-page">
          <div className="lecteur-outils" role="toolbar" aria-label="Navigation dans le document">
            <button className="bouton-icone" aria-label="Page précédente" disabled={page <= 1} onClick={() => aller(page - 1)}>
              <Icone nom="reduire" />
            </button>
            <ChampPage key={page} page={page} total={document.nbPages} aller={aller} />
            <button className="bouton-icone" aria-label="Page suivante" disabled={page >= document.nbPages} onClick={() => aller(page + 1)}>
              <Icone nom="agrandir" />
            </button>
            <span className="lecteur-zoom">
              <button className="bouton-icone" aria-label="Réduire l'affichage" disabled={rangZoom === 0} onClick={() => setZoom(ZOOMS[rangZoom - 1]!)}>
                <Icone nom="moins" />
              </button>
              <span role="status">{Math.round(zoom * 100)} %</span>
              <button
                className="bouton-icone"
                aria-label="Agrandir l'affichage"
                disabled={rangZoom === ZOOMS.length - 1}
                onClick={() => setZoom(ZOOMS[rangZoom + 1]!)}
              >
                <Icone nom="plus" />
              </button>
            </span>
            <label className="option">
              <input type="checkbox" checked={annotations} onChange={(e) => setAnnotations(e.target.checked)} />
              <span>Annotations du PDF</span>
            </label>
          </div>
          {pdf ? <PagePdf pdf={pdf} page={page} zoom={zoom} annotations={annotations} /> : !erreurPdf && <p role="status">Ouverture du PDF…</p>}
          <details>
            <summary>Texte de la page {page}</summary>
            <p className="lecteur-texte">{textes[page - 1] || "Le texte de cette page n'a pas pu être lu."}</p>
          </details>
        </div>
      </div>
    </div>
  );
}

function Recherche({ textes, aller }: { textes: string[]; aller: (page: number) => void }) {
  const id = useId();
  const [saisie, setSaisie] = useState('');
  const pages = useMemo(() => textes.map(normaliser), [textes]);
  const recherche = normaliser(saisie);
  const trouvees = recherche.length < 2 ? [] : pages.flatMap((texte, i) => (texte.includes(recherche) ? [i + 1] : []));
  return (
    <div className="champ">
      <label htmlFor={id}>Rechercher dans ce document</label>
      <input id={id} type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
      {recherche.length >= 2 && (
        <>
          <p role="status" className="aide-champ">
            {trouvees.length === 0 ? 'Aucune page trouvée.' : `${trouvees.length} ${trouvees.length > 1 ? 'pages trouvées' : 'page trouvée'}`}
          </p>
          <div className="pages-trouvees">
            {trouvees.map((numero) => (
              <button key={numero} className="bouton-lien" aria-label={`Page ${numero}`} onClick={() => aller(numero)}>
                {numero}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Découpage proposé automatiquement, que l'utilisateur corrige puis valide. */
function Plan(props: {
  document: DocumentImporte;
  page: number;
  aller: (page: number) => void;
  enregistrer: (changements: Partial<DocumentImporte>) => Promise<boolean>;
}) {
  const { document, page, aller, enregistrer } = props;
  const [brouillon, setBrouillon] = useState<EntreePlan[] | null>(null);
  const liste = useRef<HTMLUListElement>(null);
  const courante = [...document.plan].reverse().find((entree) => entree.page <= page);
  // La liste suit la page affichée, sans faire défiler le reste de l'écran.
  useEffect(() => {
    const element = liste.current?.querySelector<HTMLElement>('[aria-current]');
    if (liste.current && element) liste.current.scrollTop = element.offsetTop - liste.current.clientHeight / 3;
  }, [courante?.id, brouillon]);
  const changer = (id: string, changements: Partial<EntreePlan>) =>
    setBrouillon((plan) => plan!.map((entree) => (entree.id === id ? { ...entree, ...changements } : entree)));

  if (brouillon) {
    const invalide = brouillon.some((e) => !e.titre.trim() || !Number.isInteger(e.page) || e.page < 1 || e.page > document.nbPages);
    return (
      <section className="plan-document">
        <h2>Corriger le découpage</h2>
        <ul>
          {brouillon.map((entree) => (
            <li key={entree.id} className="plan-edition">
              <input type="text" aria-label="Titre" value={entree.titre} maxLength={200} onChange={(e) => changer(entree.id, { titre: e.target.value })} />
              <select aria-label={`Niveau de ${entree.titre}`} value={entree.niveau} onChange={(e) => changer(entree.id, { niveau: Number(e.target.value) as 1 | 2 })}>
                <option value={1}>Chapitre</option>
                <option value={2}>Section</option>
              </select>
              <input
                type="number"
                aria-label={`Page de ${entree.titre}`}
                min={1}
                max={document.nbPages}
                value={entree.page || ''}
                onChange={(e) => changer(entree.id, { page: Number(e.target.value) })}
              />
              <button className="bouton-icone" aria-label={`Retirer ${entree.titre}`} onClick={() => setBrouillon(brouillon.filter((e) => e.id !== entree.id))}>
                <Icone nom="corbeille" />
              </button>
            </li>
          ))}
        </ul>
        {invalide && <Message type="attention">Chaque ligne doit avoir un titre et une page entre 1 et {document.nbPages}.</Message>}
        <div className="actions">
          <button className="bouton" onClick={() => setBrouillon([...brouillon, { id: crypto.randomUUID(), niveau: 1, titre: `Chapitre page ${page}`, page }])}>
            Ajouter la page {page}
          </button>
          <button
            className="bouton principal"
            disabled={invalide}
            onClick={async () => {
              const plan = trierPlan(brouillon.map((entree) => ({ ...entree, titre: entree.titre.trim() })));
              if (await enregistrer({ plan, planVerifie: true })) setBrouillon(null);
            }}
          >
            Enregistrer le découpage
          </button>
          <button className="bouton-lien" onClick={() => setBrouillon(null)}>
            Annuler
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="plan-document">
      <h2>Découpage</h2>
      {!document.planVerifie && (
        <p className="aide-champ">
          {document.plan.length > 0
            ? "Proposé automatiquement d'après les titres. Vérifie-le et corrige-le si besoin."
            : "Aucun chapitre n'a été reconnu. Tu peux créer le découpage toi-même."}
        </p>
      )}
      <ul ref={liste} className="plan-entrees">
        {document.plan.map((entree) => (
          <li key={entree.id} className={`niveau-${entree.niveau}`}>
            <button aria-current={entree.id === courante?.id ? 'location' : undefined} onClick={() => aller(entree.page)}>
              <span>{entree.titre}</span> <span className="discret">{entree.page}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button className="bouton-lien" onClick={() => setBrouillon(document.plan)}>
          Corriger le découpage
        </button>
        {!document.planVerifie && document.plan.length > 0 && (
          <button className="bouton-lien" onClick={() => void enregistrer({ planVerifie: true })}>
            Il est correct
          </button>
        )}
      </div>
    </section>
  );
}
