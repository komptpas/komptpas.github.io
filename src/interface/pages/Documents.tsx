import { filtreFichier } from '../appareil';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { installerPaquet, listerPaquets, ouvrirFichierCours, retirerPaquet } from '../../coordination/cours';
import { importerDocument, listerDocuments, modifierDocument, supprimerDocument } from '../../coordination/documents';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import { NIVEAUX, type Niveau, type Paquet } from '../../contenu/types';
import type { DocumentImporte, TypeDocument } from '../../donnees/modeles';
import { Confirmation, Dialogue } from '../composants/Dialogue';
import { Message } from '../composants/Message';
import { dateCourte, messageErreur, taille } from '../texte';

export const TYPES_DOCUMENT: Record<TypeDocument, string> = {
  syllabus: 'Syllabus',
  exercices: 'Exercices',
  corrige: 'Corrigé',
  autre: 'Autre document',
};

type Fenetre =
  | { nom: 'pdf' | 'cours' }
  | { nom: 'modifier' | 'supprimer'; document: DocumentImporte }
  | { nom: 'retirer'; paquet: Paquet };

export function Documents() {
  const { profil, enregistreur } = useProfil();
  const [fenetre, setFenetre] = useState<Fenetre | null>(null);
  const [reussite, setReussite] = useState('');
  const { etat, valeur, recharger } = useDonnees(async () => {
    const [documents, paquets] = await Promise.all([listerDocuments(profil.id), listerPaquets(profil.id)]);
    return { documents, paquets };
  }, [profil.id]);
  const fermer = () => setFenetre(null);
  const terminer = (message: string) => {
    setReussite(message);
    fermer();
    recharger();
  };

  return (
    <>
      <div className="entete-page">
        <p className="discret">
          <Link to="/cours">Mes cours</Link> › Mes documents
        </p>
        <h1>Mes documents</h1>
        <p>
          Tes fichiers restent dans ce navigateur. Ils ne sont ni envoyés ni publiés, mais ils font partie de tes sauvegardes.
        </p>
      </div>
      {reussite && <Message type="reussite">{reussite}</Message>}
      {etat.statut === 'erreur' && <Message type="erreur">Tes documents n'ont pas pu être lus. Recharge la page.</Message>}

      <section className="bloc">
        <h2>PDF</h2>
        <button className="bouton principal" onClick={() => setFenetre({ nom: 'pdf' })}>
          Importer un PDF
        </button>
        <p className="discret">
          Importe un syllabus, un corrigé ou des exercices. Le site lit le texte pour repérer les chapitres ; il n'analyse ni les images,
          ni les schémas, ni l'écriture manuscrite.
        </p>
        <ul className="liste-profils liste-documents">
          {valeur?.documents.map((document) => (
            <li key={document.id}>
              <span className="nom">
                <Link to={`/cours/documents/${document.id}`}>{document.nom}</Link>
                <small>
                  {[TYPES_DOCUMENT[document.type], document.niveau, `${document.nbPages} pages`, taille(document.taille)]
                    .filter(Boolean)
                    .join(', ')}
                </small>
                <small>
                  {document.pagesSansTexte.length > 0
                    ? `Texte lu sur ${document.nbPages - document.pagesSansTexte.length} pages sur ${document.nbPages}`
                    : 'Texte lu sur toutes les pages'}
                  {!document.planVerifie && ', découpage à vérifier'}
                </small>
              </span>
              <button className="bouton-lien" aria-label={`Modifier ${document.nom}`} onClick={() => setFenetre({ nom: 'modifier', document })}>
                Modifier
              </button>
              <button className="bouton-lien" aria-label={`Supprimer ${document.nom}`} onClick={() => setFenetre({ nom: 'supprimer', document })}>
                Supprimer
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="bloc">
        <h2>Fichiers de cours</h2>
        <p>
          Un fichier de cours (.kpcours) ajoute à Mes cours les chapitres et les exercices préparés à partir d'un syllabus. Garde-le
          pour ton usage personnel.
        </p>
        <button className="bouton" onClick={() => setFenetre({ nom: 'cours' })}>
          Importer un fichier de cours
        </button>
        <ul className="liste-profils">
          {valeur?.paquets.map(({ id, paquet, importeLe }) => (
            <li key={id}>
              <span className="nom">
                {paquet.titre}
                <small>
                  Version {paquet.revision}, importée le {dateCourte(importeLe)}
                </small>
              </span>
              <button className="bouton-lien" aria-label={`Retirer ${paquet.titre}`} onClick={() => setFenetre({ nom: 'retirer', paquet })}>
                Retirer
              </button>
            </li>
          ))}
        </ul>
      </section>

      {fenetre?.nom === 'pdf' && <ImportPdf fermer={fermer} terminer={terminer} />}
      {fenetre?.nom === 'cours' && <ImportCours fermer={fermer} terminer={terminer} />}
      {fenetre?.nom === 'modifier' && <Modifier document={fenetre.document} fermer={fermer} terminer={terminer} />}
      {fenetre?.nom === 'supprimer' && (
        <Confirmation
          titre="Supprimer ce document ?"
          action="Supprimer le document"
          fermer={fermer}
          confirmer={async () => {
            await enregistreur.vider();
            await supprimerDocument(profil.id, fenetre.document.id);
            terminer(`« ${fenetre.document.nom} » a été supprimé.`);
          }}
        >
          <p>
            « {fenetre.document.nom} » et son découpage seront effacés de ce navigateur. Le fichier d'origine sur ton ordinateur n'est
            pas touché. Tes travaux et tes notes sont conservés.
          </p>
        </Confirmation>
      )}
      {fenetre?.nom === 'retirer' && (
        <Confirmation
          titre="Retirer ce fichier de cours ?"
          action="Retirer le fichier"
          fermer={fermer}
          confirmer={async () => {
            await retirerPaquet(profil.id, fenetre.paquet.id);
            terminer(`« ${fenetre.paquet.titre} » a été retiré.`);
          }}
        >
          <p>
            Ses chapitres et ses exercices n'apparaîtront plus dans Mes cours. Tes travaux sont conservés et tu pourras réimporter le
            fichier.
          </p>
        </Confirmation>
      )}
    </>
  );
}

function ChampsDocument(props: {
  type: TypeDocument;
  niveau: Niveau | null;
  desactive?: boolean;
  changer: (valeurs: { type?: TypeDocument; niveau?: Niveau | null }) => void;
}) {
  const id = useId();
  return (
    <>
      <div className="champ">
        <label htmlFor={`${id}-type`}>Type de document</label>
        <select id={`${id}-type`} disabled={props.desactive} value={props.type} onChange={(e) => props.changer({ type: e.target.value as TypeDocument })}>
          {Object.entries(TYPES_DOCUMENT).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </select>
      </div>
      <div className="champ">
        <label htmlFor={`${id}-niveau`}>Niveau</label>
        <select
          id={`${id}-niveau`}
          disabled={props.desactive}
          value={props.niveau ?? ''}
          onChange={(e) => props.changer({ niveau: (e.target.value || null) as Niveau | null })}
        >
          <option value="">Non précisé</option>
          {NIVEAUX.map((niveau) => (
            <option key={niveau}>{niveau}</option>
          ))}
        </select>
      </div>
    </>
  );
}

interface PropsFenetre {
  fermer: () => void;
  terminer: (message: string) => void;
}

function ImportPdf({ fermer, terminer }: PropsFenetre) {
  const { profil } = useProfil();
  const id = useId();
  const [infos, setInfos] = useState<{ type: TypeDocument; niveau: Niveau | null }>({ type: 'syllabus', niveau: null });
  const [fichier, setFichier] = useState<File>();
  const [etape, setEtape] = useState<{ message: string; fait?: number; total?: number }>();
  const [erreur, setErreur] = useState('');
  const arret = useRef<AbortController>(undefined);
  useEffect(() => () => arret.current?.abort(), []);

  const importer = async () => {
    if (!fichier) return setErreur('Choisis un fichier PDF.');
    setErreur('');
    arret.current = new AbortController();
    try {
      const document = await importerDocument(
        profil.id,
        fichier,
        infos,
        (message, avancement) => setEtape({ message, ...avancement }),
        arret.current.signal,
      );
      const sans = document.pagesSansTexte.length;
      terminer(
        `« ${document.nom} » est importé : ${document.nbPages} pages, ${document.plan.filter((e) => e.niveau === 1).length} chapitres repérés.` +
          (sans > 0
            ? ` L'analyse est partielle : ${sans} ${sans > 1 ? "pages ne contiennent presque pas de texte et n'ont" : "page ne contient presque pas de texte et n'a"} pas pu être ${sans > 1 ? 'analysées' : 'analysée'}.`
            : '') +
          ' Ouvre-le pour vérifier le découpage proposé.',
      );
    } catch (cause) {
      if (!arret.current.signal.aborted) setErreur(messageErreur(cause));
      setEtape(undefined);
    }
  };

  return (
    <Dialogue titre="Importer un PDF" fermer={fermer}>
      <form
        id={`${id}-form`}
        className="formulaire"
        onSubmit={(evenement) => {
          evenement.preventDefault();
          void importer();
        }}
      >
        <div className="champ">
          <label htmlFor={`${id}-fichier`}>Fichier PDF</label>
          <input
            id={`${id}-fichier`}
            type="file"
            accept="application/pdf,.pdf"
            disabled={!!etape}
            onChange={(e) => {
              setFichier(e.target.files?.[0]);
              setErreur('');
            }}
          />
        </div>
        <ChampsDocument {...infos} desactive={!!etape} changer={(valeurs) => setInfos({ ...infos, ...valeurs })} />
      </form>
      {erreur && <Message type="erreur">{erreur}</Message>}
      {etape && (
        <div className="champ">
          <p role="status">{etape.message}</p>
          {etape.total && <progress className="jauge" value={etape.fait} max={etape.total} aria-label="Pages lues" />}
        </div>
      )}
      <div className="actions fin">
        <button className="bouton" onClick={fermer}>
          {etape ? "Arrêter l'import" : 'Annuler'}
        </button>
        <button className="bouton principal" form={`${id}-form`} disabled={!!etape}>
          Importer
        </button>
      </div>
    </Dialogue>
  );
}

function ImportCours({ fermer, terminer }: PropsFenetre) {
  const { profil } = useProfil();
  const id = useId();
  const [ouvert, setOuvert] = useState<{ paquet: Paquet; existant?: Paquet }>();
  const [erreur, setErreur] = useState('');
  const { paquet, existant } = ouvert ?? {};
  const chapitres = paquet?.matieres.flatMap((matiere) => matiere.chapitres) ?? [];
  const exercices = chapitres.reduce((total, chapitre) => total + chapitre.exercices.length, 0);
  return (
    <Dialogue titre="Importer un fichier de cours" fermer={fermer}>
      {!paquet && (
        <div className="champ">
          <label htmlFor={`${id}-fichier`}>Fichier de cours (.kpcours)</label>
          <input
            id={`${id}-fichier`}
            type="file"
            accept={filtreFichier('.kpcours')}
            onChange={(evenement) => {
              const champ = evenement.target;
              const fichier = champ.files?.[0];
              if (!fichier) return;
              setErreur('');
              ouvrirFichierCours(profil.id, fichier)
                .then(setOuvert, (cause) => setErreur(messageErreur(cause)))
                .finally(() => (champ.value = ''));
            }}
          />
        </div>
      )}
      {paquet && (
        <>
          <dl className="resume">
            <dt>Titre</dt>
            <dd>{paquet.titre}</dd>
            <dt>Version</dt>
            <dd>{paquet.revision}</dd>
            <dt>Contenu</dt>
            <dd>
              {chapitres.length} chapitres, {exercices} exercices
            </dd>
          </dl>
          {existant && (
            <Message type="attention">
              {paquet.revision < existant.revision
                ? `Ce fichier est plus ancien que celui que tu utilises (version ${existant.revision}). `
                : `Il remplacera la version ${existant.revision} que tu utilises. `}
              Tes travaux ne changent pas.
            </Message>
          )}
        </>
      )}
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="actions fin">
        <button className="bouton" onClick={fermer}>
          Annuler
        </button>
        {paquet && (
          <button
            className="bouton principal"
            onClick={() =>
              installerPaquet(profil.id, paquet).then(
                () => terminer(`« ${paquet.titre} » est disponible dans Mes cours.`),
                (cause) => setErreur(messageErreur(cause)),
              )
            }
          >
            {existant ? `Remplacer la version ${existant.revision}` : 'Ajouter à mes cours'}
          </button>
        )}
      </div>
    </Dialogue>
  );
}

function Modifier({ document, fermer, terminer }: PropsFenetre & { document: DocumentImporte }) {
  const { profil } = useProfil();
  const id = useId();
  const [infos, setInfos] = useState({ nom: document.nom, type: document.type, niveau: document.niveau });
  const [erreur, setErreur] = useState('');
  return (
    <Dialogue titre="Modifier le document" fermer={fermer}>
      <form
        id={`${id}-form`}
        className="formulaire"
        onSubmit={(evenement) => {
          evenement.preventDefault();
          const nom = infos.nom.trim();
          if (!nom) return setErreur('Indique un nom.');
          modifierDocument(profil.id, document.id, { ...infos, nom }).then(
            () => terminer('Le document a été modifié.'),
            (cause) => setErreur(messageErreur(cause)),
          );
        }}
      >
        <div className="champ">
          <label htmlFor={`${id}-nom`}>Nom</label>
          <input id={`${id}-nom`} type="text" maxLength={200} value={infos.nom} onChange={(e) => setInfos({ ...infos, nom: e.target.value })} />
        </div>
        <ChampsDocument {...infos} changer={(valeurs) => setInfos({ ...infos, ...valeurs })} />
      </form>
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="actions fin">
        <button className="bouton" onClick={fermer}>
          Annuler
        </button>
        <button className="bouton principal" form={`${id}-form`}>
          Enregistrer
        </button>
      </div>
    </Dialogue>
  );
}
