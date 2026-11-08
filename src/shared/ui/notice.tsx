import type { ReactNode } from 'react';
import { Icon } from './icon';

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <Icon name="info" />
      <div>{children}</div>
    </div>
  );
}
