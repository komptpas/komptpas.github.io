import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { cheminNote, creerFeuillesLibres, supprimerNote, titreNote as titreAffiche } from '../../coordination/feuillesLibres';
import { useProfil } from '../../coordination/session';
import { useDonnees } from '../../coordination/useDonnees';
import { demanderVerrou, type EtatVerrou } from '../../coordination/verrous';
import { lire, lister, type Operation } from '../../donnees/depot';
import type { Activite, Note } from '../../donnees/modeles';
import { Confirmation } from '../composants/Dialogue';
import { Icone } from '../composants/Icone';
import { Message } from '../composants/Message';
import { dateHeure, messageErreur } from '../texte';

export function Notes() {
  const { profil, preferences, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const [aSupprimer, setASupprimer] = useState<Note>();
  const [erreur, setErreur] = useState('');
  const { etat, valeur: notes, recharger } = useDonnees(async () => {
    await enregistreur.vider();
    return (await lister<Note>('notes', profil.id)).sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
  }, [profil.id]);

  const creer = () => {
    const maintenant = new Date().toISOString();
    const note: Note = { id: crypto.randomUUID(), titre: '', texte: '', creeLe: maintenant, modifieLe: maintenant };
    enregistreur.programmer({ type: 'mettre', magasin: 'notes', valeur: note });
    void naviguer(`/notes/${note.id}`);
  };

  return (
    <>
      <div className="entete-page">
        <h1>Notes et brouillons</h1>
        <p>Garde ici tes résumés, tes questions et tes calculs. Les feuilles libres ouvrent le bureau, sans énoncé. Rien n'est corrigé ici.</p>
      </div>
      <div className="actions">
        <button className="bouton principal" onClick={creer}>
          <Icone nom="plus" /> Nouvelle note
        </button>
        <button
          className="bouton"
          onClick={() =>
            creerFeuillesLibres(enregistreur, preferences.bureau)
              .then((id) => naviguer(`/bureau/libre/${id}`))
              .catch((cause) => setErreur(messageErreur(cause)))
          }
        >
          <Icone nom="plus" /> Nouvelles feuilles libres
        </button>
      </div>
      {erreur && <Message type="erreur">{erreur}</Message>}
      {etat.statut === 'erreur' && <Message type="erreur">Tes notes n'ont pas pu être lues. Recharge la page.</Message>}
      {notes?.length === 0 && <p className="discret">Tu n'as pas encore de note ni de feuille libre.</p>}
      {notes && notes.length > 0 && (
        <ul className="liste-notes">
          {notes.map((note) => (
            <li key={note.id}>
              <Link to={cheminNote(note)}>
                <strong>{titreAffiche(note)}</strong>
                {note.texte.trim() && <span className="extrait">{note.texte.trim().slice(0, 160)}</span>}
                <small>
                  {note.genre === 'feuilles' ? 'Feuilles libres, modifiées' : 'Note, modifiée'} le {dateHeure(note.modifieLe)}
                </small>
              </Link>
              {note.genre === 'feuilles' && (
                <button className="bouton-icone" aria-label={`Supprimer : ${titreAffiche(note)}`} title="Supprimer" onClick={() => setASupprimer(note)}>
                  <Icone nom="corbeille" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {aSupprimer && (
        <Confirmation
          titre="Supprimer ces feuilles ?"
          action="Supprimer les feuilles"
          fermer={() => setASupprimer(undefined)}
          confirmer={async () => {
            await supprimerNote(enregistreur, profil.id, aSupprimer);
            recharger();
          }}
        >
          <p>« {titreAffiche(aSupprimer)} » et tout son contenu seront effacés. Tu ne pourras pas les récupérer.</p>
        </Confirmation>
      )}
    </>
  );
}

export function EditeurNote() {
  const { id = '' } = useParams();
  return <Editeur key={id} id={id} />;
}

function Editeur({ id }: { id: string }) {
  const { profil, enregistreur } = useProfil();
  const naviguer = useNavigate();
  const [verrou, setVerrou] = useState<EtatVerrou>('attente');
  const [note, setNote] = useState<Note | null>();
  const [erreurLecture, setErreurLecture] = useState(false);
  const [suppression, setSuppression] = useState(false);
  const zone = useRef<HTMLTextAreaElement>(null);
  const position = useRef<{ curseur: number; defilement: number }>(undefined);
  const lectureSeule = verrou !== 'obtenu';

  useEffect(() => {
    const demande = demanderVerrou(`note:${profil.id}:${id}`, setVerrou);
    return () => {
      // L'autre onglet ne prend la main qu'une fois nos modifications écrites.
      void enregistreur.vider().finally(demande.liberer);
    };
  }, [profil.id, id, enregistreur]);

  useEffect(() => {
    if (verrou === 'attente') return;
    let annule = false;
    void (async () => {
      try {
        await enregistreur.vider();
        const [lue, activite] = await Promise.all([
          lire<Note>('notes', profil.id, id),
          lire<Activite>('parametres', profil.id, 'activite'),
        ]);
        if (annule) return;
        if (activite?.cibleId === id) {
          position.current = { curseur: activite.curseur ?? 0, defilement: activite.defilement ?? 0 };
        }
        setNote(lue ?? null);
        if (lue && verrou === 'obtenu') enregistreur.programmer(activiteDe(lue, position.current));
      } catch {
        if (!annule) setErreurLecture(true);
      }
    })();
    return () => {
      annule = true;
    };
  }, [verrou, profil.id, id, enregistreur]);

  // Reprise exacte : curseur et défilement retrouvés dès l'affichage du texte.
  const prete = note != null && !lectureSeule;
  useLayoutEffect(() => {
    if (!prete || !zone.current) return;
    zone.current.focus({ preventScroll: true });
    if (!position.current) return;
    const { curseur, defilement } = position.current;
    zone.current.setSelectionRange(curseur, curseur);
    zone.current.scrollTop = defilement;
  }, [prete]);

  if (erreurLecture) return <Message type="erreur">Cette note n'a pas pu être lue. Recharge la page.</Message>;
  if (note === undefined) return <p role="status">Ouverture de la note…</p>;
  if (note === null) {
    return (
      <div className="entete-page">
        <h1>Note introuvable</h1>
        <p>Elle a été supprimée ou appartient à un autre profil.</p>
        <p>
          <Link to="/notes">Voir mes notes</Link>
        </p>
      </div>
    );
  }

  const modifier = (changements: Partial<Note>) => {
    const modifiee = { ...note, ...changements, modifieLe: new Date().toISOString() };
    setNote(modifiee);
    memoriserPosition();
    enregistreur.programmer({ type: 'mettre', magasin: 'notes', valeur: modifiee }, activiteDe(modifiee, position.current));
  };
  const memoriserPosition = () => {
    if (!zone.current) return;
    position.current = { curseur: zone.current.selectionStart, defilement: zone.current.scrollTop };
  };
  const suivrePosition = () => {
    if (lectureSeule) return;
    const avant = position.current;
    memoriserPosition();
    if (avant?.curseur === position.current?.curseur && avant?.defilement === position.current?.defilement) return;
    enregistreur.programmer(activiteDe(note, position.current));
  };

  return (
    <div className="editeur">
      <h1 className="visuellement-cache">{titreAffiche(note)}</h1>
      <div className="actions">
        <Link to="/notes">Toutes mes notes</Link>
        <button className="bouton-lien" style={{ marginLeft: 'auto' }} disabled={lectureSeule} onClick={() => setSuppression(true)}>
          Supprimer cette note
        </button>
      </div>
      <div className="formulaire">
        {verrou === 'refuse' && (
          <Message type="attention">
            Cette note est ouverte dans un autre onglet. Tu peux la lire ici ; elle deviendra modifiable quand tu fermeras
            l'autre onglet.
          </Message>
        )}
        <input
          className="editeur-titre"
          type="text"
          aria-label="Titre de la note"
          placeholder="Note sans titre"
          maxLength={200}
          readOnly={lectureSeule}
          value={note.titre}
          onChange={(e) => modifier({ titre: e.target.value })}
        />
      </div>
      <textarea
        ref={zone}
        aria-label="Texte de la note"
        placeholder="Écris ici…"
        readOnly={lectureSeule}
        value={note.texte}
        onChange={(e) => modifier({ texte: e.target.value })}
        onSelect={suivrePosition}
        onScroll={suivrePosition}
      />
      {suppression && (
        <Confirmation
          titre="Supprimer cette note ?"
          action="Supprimer la note"
          fermer={() => setSuppression(false)}
          confirmer={async () => {
            enregistreur.programmer(
              { type: 'supprimer', magasin: 'notes', id },
              { type: 'supprimer', magasin: 'parametres', id: 'activite' },
            );
            if (!(await enregistreur.vider())) throw new Error("La note n'a pas pu être supprimée. Réessaie.");
            void naviguer('/notes');
          }}
        >
          <p>« {titreAffiche(note)} » et tout son texte seront effacés. Tu ne pourras pas les récupérer.</p>
        </Confirmation>
      )}
    </div>
  );
}

function activiteDe(note: Note, position?: { curseur: number; defilement: number }): Operation {
  const activite: Activite = {
    id: 'activite',
    type: 'note',
    cibleId: note.id,
    titre: titreAffiche(note),
    chemin: `/notes/${note.id}`,
    le: new Date().toISOString(),
    ...position,
  };
  return { type: 'mettre', magasin: 'parametres', valeur: activite };
}
