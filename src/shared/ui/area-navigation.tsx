import { Link, NavLink, useLocation } from 'react-router-dom';

export function AreaNavigation() {
  const { pathname } = useLocation();
  const isStorefront = !/^\/(seller|admin)(\/|$)/.test(pathname);
  return (
    <nav aria-label="Application areas" className="area-navigation">
      <Link to="/" aria-current={isStorefront ? 'page' : undefined}>
        Storefront
      </Link>
      <NavLink to="/seller">Seller dashboard</NavLink>
      <NavLink to="/admin">Admin dashboard</NavLink>
    </nav>
  );
}
