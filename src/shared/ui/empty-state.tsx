import type { ReactNode } from 'react';
import { Icon } from './icon';
import type { IconName } from './icon';

export function EmptyState({
  title,
  description,
  icon = 'box',
  action,
}: {
  title: string;
  description: string;
  icon?: IconName;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon">
        <Icon name={icon} />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
