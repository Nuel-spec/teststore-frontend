import { NavLink } from 'react-router-dom';
import { Icon } from './icon';
import type { IconName } from './icon';

export type NavigationItem = { label: string; to: string; icon: IconName };

export function WorkspaceNavigation({
  items,
  label,
}: {
  items: readonly NavigationItem[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="workspace-navigation">
      {items.map((item, index) => (
        <NavLink key={item.to} to={item.to} end={index === 0}>
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
