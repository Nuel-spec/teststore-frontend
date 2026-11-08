import { NavLink } from 'react-router-dom';

export function AreaNavigation() {
  return (
    <nav aria-label="Application areas" className="area-navigation">
      <NavLink to="/" end>
        Storefront
      </NavLink>
      <NavLink to="/seller">Seller dashboard</NavLink>
      <NavLink to="/admin">Admin dashboard</NavLink>
    </nav>
  );
}
