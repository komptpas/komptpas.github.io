import type { ReactNode } from 'react';
import { Icone } from './Icone';

const ICONES = { erreur: 'erreurs', attention: 'attention', reussite: 'valide' } as const;

export function Message({ type, children }: { type: keyof typeof ICONES; children: ReactNode }) {
  return (
    <div className={`message ${type}`} role={type === 'erreur' ? 'alert' : 'status'}>
      <Icone nom={ICONES[type]} />
      <div>{children}</div>
    </div>
  );
}
