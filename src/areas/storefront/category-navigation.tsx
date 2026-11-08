import { NavLink } from 'react-router-dom';
import { storeNavigation } from './navigation';
import { Icon } from '../../shared/ui/icon';

export function CategoryNavigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav
      className={
        mobile
          ? 'category-navigation category-navigation--mobile'
          : 'category-navigation'
      }
      aria-label={mobile ? 'Mobile categories' : 'Categories'}
    >
      {storeNavigation.map((item, index) => (
        <NavLink to={item.to} end key={item.to}>
          {index === 0 && <Icon name="grid" />}
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
