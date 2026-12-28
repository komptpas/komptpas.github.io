import { Fragment, useState } from 'react';
import type { Bloc, Rubrique, Source } from '../../contenu/types';
import { enCentimes, totalRubriques } from '../../contenu/validation';
import { dateCourte, montant } from '../texte';
import { Icone } from './Icone';

type Sources = Map<string, Source>;

/** Affiche un contenu de cours. Le texte n'est jamais interprété comme du HTML. */
export function Blocs({ blocs, sources }: { blocs: Bloc[]; sources: Sources }) {
  return (
    <>
      {blocs.map((bloc, rang) => (
        <UnBloc key={rang} bloc={bloc} sources={sources} />
      ))}
    </>
  );
}

/** Un montant s'aligne à droite, comme dans tout tableau comptable. */
const MONTANT = /^\**[+−-]?\s?\d{1,3}(?:\s?\d{3})*,\d{2}(?:\s?€)?\**$/;
const estColonneDeMontants = (lignes: string[][], rang: number) => {
  const remplies = lignes.map((l) => l[rang]).filter((c): c is string => !!c);
  return remplies.length > 0 && remplies.every((c) => MONTANT.test(c));
};

function UnBloc({ bloc, sources }: { bloc: Bloc; sources: Sources }) {
  switch (bloc.type) {
    case 'texte':
      return (
        <p>
          <Texte valeur={bloc.texte} />
        </p>
      );
    case 'liste': {
      const elements = bloc.elements.map((element, rang) => (
        <li key={rang}>
          <Texte valeur={element} />
        </li>
      ));
      return bloc.ordonnee ? <ol className="cours-liste">{elements}</ol> : <ul className="cours-liste">{elements}</ul>;
    }
    case 'definition':
      return (
        <p className="cours-definition">
          <strong>{bloc.terme}</strong>
          <Texte valeur={bloc.texte} />
        </p>
      );
    case 'retenir':
    case 'attention':
      return (
        <div className={`encadre ${bloc.type}`}>
          <p className="encadre-titre">
            <Icone nom={bloc.type === 'retenir' ? 'favoris' : 'attention'} /> {bloc.type === 'retenir' ? 'À retenir' : 'Attention'}
          </p>
          <p>
            <Texte valeur={bloc.texte} />
          </p>
        </div>
      );
    case 'regle': {
      const source = sources.get(bloc.source);
      return (
        <div className="encadre regle">
          <p className="encadre-titre">
            <Icone nom="examens" /> Règle belge
          </p>
          <p>
            <Texte valeur={bloc.texte} />
          </p>
          <p className="discret source">
            Source : {source?.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.titre}</a> : source?.titre}
            {bloc.periode && `. ${bloc.periode}`}
            {source?.verifieLe && `. Vérifié le ${dateCourte(source.verifieLe)}`}.
          </p>
        </div>
      );
    }
    case 'tableau':
      return (
        <div className="tableau-cadre" tabIndex={0} role="group" aria-label={bloc.legende}>
          <table className="tableau">
            <caption>{bloc.legende}</caption>
            <thead>
              <tr>
                {bloc.entetes.map((entete, rang) => (
                  <th key={rang} scope="col" className={estColonneDeMontants(bloc.lignes, rang) ? 'montant' : undefined}>
                    {entete}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloc.lignes.map((ligne, rang) => (
                <tr key={rang}>
                  {ligne.map((cellule, colonne) => (
                    <td key={colonne} className={MONTANT.test(cellule) ? 'montant' : undefined}>
                      <Texte valeur={cellule} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'bilan':
      return <Bilan titre={bloc.titre} actif={bloc.actif} passif={bloc.passif} />;
    case 'image':
      return <img className="image-cours" src={bloc.donnees} alt={bloc.description} />;
    case 'exemple':
      return <Exemple bloc={bloc} sources={sources} />;
  }
}

function Bilan({ titre, actif, passif }: { titre: string; actif: Rubrique[]; passif: Rubrique[] }) {
  return (
    <figure className="bilan">
      <figcaption>{titre}</figcaption>
      <div className="bilan-cotes">
        <Cote nom="Actif" rubriques={actif} />
        <Cote nom="Passif" rubriques={passif} />
      </div>
    </figure>
  );
}

function Cote({ nom, rubriques }: { nom: string; rubriques: Rubrique[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">{nom}</th>
          <th scope="col">
            <span className="visuellement-cache">Montant en euros</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rubriques.map((rubrique, rang) => (
          <Fragment key={rang}>
            <tr className="bilan-rubrique">
              <th scope="row">{rubrique.intitule}</th>
              <td>{montant(totalRubriques([rubrique]))}</td>
            </tr>
            {rubrique.lignes.map((ligne, n) => (
              <tr key={n}>
                <td>{ligne.intitule}</td>
                <td>{montant(enCentimes(ligne.montant))}</td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total {nom === 'Actif' ? "de l'actif" : 'du passif'}</th>
          <td>{montant(totalRubriques(rubriques))}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Exemple résolu : l'étudiant peut chercher avant de découvrir chaque étape. */
function Exemple({ bloc, sources }: { bloc: Extract<Bloc, { type: 'exemple' }>; sources: Sources }) {
  const [visibles, setVisibles] = useState(0);
  const total = bloc.etapes.length;
  return (
    <section className="exemple">
      <h3>Exemple résolu : {bloc.titre}</h3>
      <Blocs blocs={bloc.enonce} sources={sources} />
      <ol aria-live="polite">
        {bloc.etapes.slice(0, visibles).map((etape, rang) => (
          <li key={rang}>
            <h4>
              Étape {rang + 1}. {etape.titre}
            </h4>
            <Blocs blocs={etape.blocs} sources={sources} />
          </li>
        ))}
      </ol>
      <div className="actions">
        {visibles < total && (
          <>
            <button className="bouton" onClick={() => setVisibles(visibles + 1)}>
              {visibles === 0 ? 'Voir la première étape' : 'Étape suivante'}
            </button>
            {total - visibles > 1 && (
              <button className="bouton-lien" onClick={() => setVisibles(total)}>
                Tout afficher
              </button>
            )}
          </>
        )}
        {visibles > 0 && (
          <button className="bouton-lien" onClick={() => setVisibles(0)}>
            Masquer la résolution
          </button>
        )}
      </div>
    </section>
  );
}

function Texte({ valeur }: { valeur: string }) {
  return valeur.split('**').map((partie, rang) => (rang % 2 ? <strong key={rang}>{partie}</strong> : partie));
}
