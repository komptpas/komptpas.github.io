import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { messageErreur } from '../texte';
import { Message } from './Message';

/** Fenêtre modale. L'élément natif gère le clavier, Échap et le retour du focus. */
export function Dialogue({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialogue = ref.current;
    if (dialogue && !dialogue.open) dialogue.showModal();
    return () => dialogue?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialogue"
      aria-labelledby={id}
      onCancel={(evenement) => {
        evenement.preventDefault();
        fermer();
      }}
    >
      <h2 id={id}>{titre}</h2>
      {children}
    </dialog>
  );
}

/** Confirmation d'une action destructrice : le bouton nomme l'action, « Annuler » reçoit le focus. */
export function Confirmation(props: {
  titre: string;
  action: string;
  confirmer: () => Promise<void>;
  fermer: () => void;
  children: ReactNode;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  return (
    <Dialogue titre={props.titre} fermer={() => !enCours && props.fermer()}>
      {props.children}
      {erreur && <Message type="erreur">{erreur}</Message>}
      <div className="actions fin">
        <button className="bouton" autoFocus disabled={enCours} onClick={props.fermer}>
          Annuler
        </button>
        <button
          className="bouton principal"
          disabled={enCours}
          onClick={async () => {
            setEnCours(true);
            setErreur('');
            try {
              await props.confirmer();
              props.fermer();
            } catch (cause) {
              setErreur(messageErreur(cause));
              setEnCours(false);
            }
          }}
        >
          {props.action}
        </button>
      </div>
    </Dialogue>
  );
}
