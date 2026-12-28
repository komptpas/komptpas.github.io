import type { NomIcone } from './composants/Icone';

export interface EntreeMenu {
  chemin: string;
  titre: string;
  icone: NomIcone;
}

/** Menu validé avec le client : dix entrées, dans cet ordre. */
export const MENU: EntreeMenu[] = [
  { chemin: '/', titre: 'Accueil', icone: 'accueil' },
  { chemin: '/cours', titre: 'Mes cours', icone: 'cours' },
  { chemin: '/exercices', titre: 'Exercices', icone: 'exercices' },
  { chemin: '/examens', titre: 'Examens', icone: 'examens' },
  { chemin: '/erreurs', titre: 'Mes erreurs', icone: 'erreurs' },
  { chemin: '/progression', titre: 'Ma progression', icone: 'progression' },
  { chemin: '/favoris', titre: 'Favoris et à refaire', icone: 'favoris' },
  { chemin: '/plan-comptable', titre: 'Plan comptable', icone: 'plan' },
  { chemin: '/notes', titre: 'Notes et brouillons', icone: 'notes' },
  { chemin: '/parametres', titre: 'Paramètres et données', icone: 'parametres' },
];
