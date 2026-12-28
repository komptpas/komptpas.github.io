/** Icônes au trait, dessinées pour le site sur une grille de 24. */
const TRACES = {
  accueil: 'M4 11 12 4l8 7M6 9.500V20h4.500v-5h3v5H18V9.500',
  cours: 'M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20',
  exercices: 'M12 5H5v14h14v-7M10 14l.5-3L18 3.500 20.500 6 13 13.500z',
  examens: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3',
  erreurs: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 8v5M12 16v.2',
  progression: 'M4 20h16M7 16v-3M12 16V9M17 16V5',
  favoris: 'M7 4h10v16l-5-4-5 4z',
  plan: 'M4 5h16v14H4zM4 10h16M10 10v9',
  notes: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  parametres: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400',
  menu: 'M4 7h16M4 12h16M4 17h16',
  fermer: 'M6 6l12 12M18 6 6 18',
  reduire: 'M14 6l-6 6 6 6',
  agrandir: 'M10 6l6 6-6 6',
  valide: 'M5 12.500 10 17l9-10',
  attention: 'M12 4 2.500 20h19zM12 10v4.500M12 17v.2',
  fleche: 'M5 12h14M13 6l6 6-6 6',
  corbeille: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  plus: 'M12 5v14M5 12h14',
  moins: 'M5 12h14',
  annuler: 'M9 6 4.500 10.500 9 15M5 10.500h9a5 5 0 0 1 0 10h-3',
  selection: 'M6 4l12 8-5.500 1.200L10 19z',
  main: 'M8 12V6.500a1.500 1.500 0 0 1 3 0V11V5a1.500 1.500 0 0 1 3 0v6V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2 6.500-5.500 6.500-3 0-4.500-1.500-7-6 1-1.500 2.500-1 3.500.500',
  surligneur: 'M9 13l7.500-8.500 3.500 3-7.500 8.500zM9 13l-1.500 4 5-1M4 20.500h16',
  gomme: 'M4 15 13 6l6 6-7 7H8zM9 10l6 6M12 19h8',
  trait: 'M5 19 19 5',
  flecheDessin: 'M5 19 19 5M11 5h8v8',
  rectangle: 'M4 6h16v12H4z',
  ellipse: 'M12 6c5 0 8.500 2.700 8.500 6s-3.500 6-8.500 6-8.500-2.700-8.500-6S7 6 12 6z',
  compteT: 'M4 6h16M12 6v14',
  journal: 'M4 4h16v16H4zM4 9h16M9 9v11M15 9v11',
  bilan: 'M4 5h16v14H4zM12 5v14M6.500 9h3M14.500 9h3M6.500 13h3M14.500 13h3',
  texte: 'M4 18 9 6l5 12M5.700 14h6.600M16 8h4M16 12h4M16 16h4',
  calculatrice: 'M6 3h12v18H6zM9 6.500h6v3H9zM9 13.500v.2M12 13.500v.2M15 13.500v.2M9 17v.2M12 17v.2M15 17v.2',
  retablir: 'M15 6l4.500 4.500L15 15M19 10.500h-9a5 5 0 0 0 0 10h3',
} as const;

export type NomIcone = keyof typeof TRACES;

/** Décorative : le sens doit toujours être porté par un texte voisin ou un aria-label. */
export function Icone({ nom }: { nom: NomIcone }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRACES[nom]} />
    </svg>
  );
}
