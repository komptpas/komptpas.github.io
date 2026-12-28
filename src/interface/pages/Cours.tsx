import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { chargerCatalogue, documentDeSource } from '../../coordination/cours';
import { listerDocuments } from '../../coordination/documents';
import { noterCorrigeLu } from '../../coordination/exercices';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import type { Chapitre, ExerciceDeCours, Pages, Source } from '../../contenu/types';
import { lire } from '../../donnees/depot';
import type { Activite, DocumentImporte } from '../../donnees/modeles';
import { AnnexesRelues } from '../bureau/Documents';
import { Blocs } from '../composants/Blocs';
import { Message } from '../composants/Message';
import { PlanComptable } from '../composants/PlanComptable';
import { cheminFiche, Similaires } from './Exercices';

function useCours() {
  const { profil } = useProfil();
  return useDonnees(async () => {
    const [catalogue, documents] = await Promise.all([chargerCatalogue(profil.id), listerDocuments(profil.id)]);
    return { catalogue, documents };
  }, [profil.id]);
}

const LectureImpossible = () => <Message type="erreur">Tes cours n'ont pas pu être lus. Recharge la page.</Message>;

export function MesCours() {
  const { etat, valeur } = useCours();
  return (
    <>
      <div className="entete-page">
        <h1>Mes cours</h1>
        <p>Choisis un chapitre. Tu peux les étudier dans l'ordre que tu veux et passer aux exercices à tout moment.</p>
      </div>
      <div className="actions">
        <Link className="bouton" to="/cours/documents">
          Mes documents{valeur && valeur.documents.length > 0 && ` (${valeur.documents.length})`}
        </Link>
      </div>
      {etat.statut === 'erreur' && <LectureImpossible />}
      {valeur?.catalogue.illisibles.map((titre) => (
        <Message key={titre} type="attention">
          Le fichier de cours « {titre} » n'est plus lisible par cette version du site. Importe-le à nouveau depuis Mes documents.
        </Message>
      ))}
      {valeur?.catalogue.matieres.map((matiere) => (
        <section key={matiere.id} className="matiere">
          <h2>
            <span className="etiquette-niveau">{matiere.niveau}</span> {matiere.titre}
          </h2>
          <ul className="liste-chapitres">
            {matiere.chapitres.map((chapitre) => (
              <li key={chapitre.id}>
                <Link to={`/cours/${matiere.id}/${chapitre.id}`}>
                  <span className="chapitre-numero">{chapitre.numero}</span>
                  <span>
                    <strong>{chapitre.titre}</strong>
                    <small>{etatChapitre(chapitre)}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function etatChapitre({ notions, exercices, pages }: Chapitre) {
  if (notions.length === 0) return pages ? 'Explications à venir, pages du syllabus disponibles' : 'Explications à venir';
  const parties = [`${notions.length} ${notions.length > 1 ? 'notions' : 'notion'}`];
  if (exercices.length > 0) parties.push(`${exercices.length} ${exercices.length > 1 ? 'exercices' : 'exercice'} du cours`);
  return parties.join(', ');
}

export function PageChapitre() {
  const { matiere = '', chapitre = '' } = useParams();
  return <ContenuChapitre key={`${matiere}/${chapitre}`} matiereId={matiere} chapitreId={chapitre} />;
}

function ContenuChapitre({ matiereId, chapitreId }: { matiereId: string; chapitreId: string }) {
  const { profil, enregistreur } = useProfil();
  const { etat, valeur } = useCours();
  const [parametres] = useSearchParams();
  const cible = parametres.get('vers');
  const matiere = valeur?.catalogue.matieres.find((m) => m.id === matiereId);
  const chapitre = matiere?.chapitres.find((c) => c.id === chapitreId);
  const cle = `${matiereId}/${chapitreId}`;
  const positionLue = useRef(false);

  // Retrouve l'endroit exact de la lecture, puis suit la position.
  useEffect(() => {
    if (!chapitre) return;
    let minuterie: number | undefined;
    let annule = false;
    const memoriser = () => {
      const activite: Activite = {
        id: 'activite',
        type: 'cours',
        cibleId: cle,
        titre: `Chapitre ${chapitre.numero} : ${chapitre.titre}`,
        chemin: `/cours/${cle}`,
        le: new Date().toISOString(),
        defilement: Math.round(window.scrollY),
      };
      enregistreur.programmer(
        { type: 'mettre', magasin: 'parametres', valeur: activite },
        { type: 'mettre', magasin: 'parametres', valeur: { ...activite, id: 'dernierCours' } as { id: string } },
      );
    };
    const surDefilement = () => {
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(memoriser, 400);
    };
    void (async () => {
      if (!positionLue.current) {
        const activite = await lire<Activite>('parametres', profil.id, 'activite').catch(() => undefined);
        if (annule) return;
        positionLue.current = true;
        if (!cible && activite?.cibleId === cle && activite.defilement) window.scrollTo(0, activite.defilement);
      }
      memoriser();
      window.addEventListener('scroll', surDefilement, { passive: true });
    })();
    return () => {
      annule = true;
      window.clearTimeout(minuterie);
      window.removeEventListener('scroll', surDefilement);
    };
  }, [chapitre, cible, cle, enregistreur, profil.id]);

  useEffect(() => {
    if (chapitre && cible) aller(cible);
  }, [chapitre, cible]);

  if (etat.statut === 'erreur') return <LectureImpossible />;
  if (!valeur) return <p role="status">Ouverture du chapitre…</p>;
  if (!matiere || !chapitre) {
    return (
      <div className="entete-page">
        <h1>Chapitre introuvable</h1>
        <p>Il vient peut-être d'un fichier de cours que tu as retiré.</p>
        <p>
          <Link to="/cours">Voir mes cours</Link>
        </p>
      </div>
    );
  }

  const { sources } = valeur.catalogue;
  const pages = { sources, documents: valeur.documents };
  const rang = matiere.chapitres.indexOf(chapitre);
  const [precedent, suivant] = [matiere.chapitres[rang - 1], matiere.chapitres[rang + 1]];
  return (
    <article className="chapitre">
      <div className="entete-page">
        <p className="discret">
          <Link to="/cours">Mes cours</Link> › {matiere.niveau}, {matiere.titre}
        </p>
        <h1>
          {chapitre.numero}. {chapitre.titre}
        </h1>
        {chapitre.resume && <p>{chapitre.resume}</p>}
        <LienPages pages={chapitre.pages} {...pages} />
      </div>

      {chapitre.notions.length === 0 ? (
        <p>
          Les explications de ce chapitre ne sont pas encore rédigées.
          {chapitre.pages && ' En attendant, tu peux lire les pages correspondantes de ton syllabus.'}
        </p>
      ) : (
        <nav className="sommaire" aria-label="Dans ce chapitre">
          <h2>Dans ce chapitre</h2>
          <ul>
            {chapitre.notions.map((notion) => (
              <li key={notion.id}>
                <button className="bouton-lien" onClick={() => aller(notion.id)}>
                  {notion.titre}
                </button>
              </li>
            ))}
            {chapitre.exercices.length > 0 && (
              <li>
                <button className="bouton-lien" onClick={() => aller('exercices')}>
                  Exercices du cours ({chapitre.exercices.length})
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}

      {chapitre.notions.map((notion) => (
        <section key={notion.id} id={`vers-${notion.id}`} className="notion" tabIndex={-1}>
          <h2>{notion.titre}</h2>
          <p className="discret origine">
            {notion.origine === 'komptpas' ? "Explication rédigée par KOMPT'PAS" : 'Repris de ton syllabus'}
            <LienPages pages={notion.pages} {...pages} enLigne />
          </p>
          {notion.competences.length > 0 && (
            <div className="competences">
              <h3>Ce que tu sauras faire</h3>
              <ul className="cours-liste">
                {notion.competences.map((competence) => (
                  <li key={competence.id}>{competence.intitule}</li>
                ))}
              </ul>
            </div>
          )}
          <Blocs blocs={notion.blocs} sources={sources} />
        </section>
      ))}

      {chapitre.exercices.length > 0 && (
        <section id="vers-exercices" className="notion" tabIndex={-1}>
          <h2>Exercices du cours</h2>
          <p>Fais-les dans le bureau numérique pour recevoir une correction expliquée. Le corrigé reste consultable ici.</p>
          {chapitre.exercices.map((exercice) => (
            <Exercice key={exercice.id} exercice={exercice} {...pages} />
          ))}
        </section>
      )}

      <div className="notion">
        <Similaires exercice={{ competences: chapitre.notions.flatMap((n) => n.competences.map((c) => c.id)) }} titre="S'entraîner sur ce chapitre" />
      </div>

      <nav className="actions chapitres-voisins" aria-label="Autres chapitres">
        {precedent && <Link to={`/cours/${matiere.id}/${precedent.id}`}>Chapitre {precedent.numero} : {precedent.titre}</Link>}
        {suivant && <Link to={`/cours/${matiere.id}/${suivant.id}`}>Chapitre {suivant.numero} : {suivant.titre}</Link>}
      </nav>
    </article>
  );
}

function Exercice({ exercice, sources, documents }: { exercice: ExerciceDeCours; sources: Map<string, Source>; documents: DocumentImporte[] }) {
  const { profil } = useProfil();
  return (
    <section className="exercice-cours">
      <h3>
        {exercice.numero} {exercice.titre}
      </h3>
      <p className="discret origine">
        {exercice.origine === 'syllabus' ? 'Énoncé original de ton syllabus' : "Exercice créé par KOMPT'PAS"}
        <LienPages pages={exercice.pages} sources={sources} documents={documents} enLigne />
      </p>
      <Blocs blocs={exercice.enonce} sources={sources} />
      {exercice.annexes && <AnnexesRelues annexes={exercice.annexes} />}
      {exercice.remarque && (
        <p className="remarque">
          <strong>Remarque de KOMPT'PAS :</strong> {exercice.remarque}
        </p>
      )}
      {exercice.resolution && (
        <div className="actions">
          <Link className="bouton principal" to={cheminFiche(exercice.id)} aria-label={`Faire l'exercice ${exercice.numero}`}>
            Faire l'exercice
          </Link>
        </div>
      )}
      {exercice.corrige ? (
        <details
          onToggle={(e) => {
            // Sans gravité si l'information ne peut pas être notée : le corrigé reste lisible.
            if (e.currentTarget.open) noterCorrigeLu(profil.id, exercice.id).catch(() => {});
          }}
        >
          <summary>Voir le corrigé de l'exercice {exercice.numero}</summary>
          <div className="corrige">
            <p className="discret">
              {exercice.corrige.auteur === 'professeur'
                ? 'Corrigé du professeur, vérifié.'
                : "Corrigé établi et vérifié par KOMPT'PAS : ton syllabus n'en fournit pas."}
            </p>
            <Blocs blocs={exercice.corrige.blocs} sources={sources} />
          </div>
        </details>
      ) : (
        <p className="discret">Aucun corrigé vérifié n'est disponible.</p>
      )}
    </section>
  );
}

/** Renvoie aux pages d'origine, cliquables si l'utilisateur a importé le document correspondant. */
function LienPages(props: { pages?: Pages; sources: Map<string, Source>; documents: DocumentImporte[]; enLigne?: boolean }) {
  const { pages, sources, documents, enLigne } = props;
  if (!pages) return null;
  const source = sources.get(pages.source);
  const document = documentDeSource(documents, source);
  const libelle = pages.fin && pages.fin !== pages.debut ? `pages ${pages.debut} à ${pages.fin}` : `page ${pages.debut}`;
  const contenu = document ? <Link to={`/cours/documents/${document.id}?page=${pages.debut}`}>{libelle} du syllabus</Link> : `${libelle} de « ${source?.titre} »`;
  return enLigne ? <>, {contenu}</> : <p className="discret">Référence : {contenu}</p>;
}

function aller(id: string) {
  const section = document.getElementById(`vers-${id}`);
  section?.scrollIntoView();
  section?.focus({ preventScroll: true });
}

export function PagePlanComptable() {
  const { valeur } = useCours();
  return (
    <>
      <div className="entete-page">
        <h1>Plan comptable</h1>
        <p>Le plan comptable minimum normalisé belge (PCMN), pour les entreprises. À toi de choisir le compte qui convient.</p>
      </div>
      <PlanComptable comptesDeCours={valeur?.catalogue.comptes ?? []} />
    </>
  );
}
