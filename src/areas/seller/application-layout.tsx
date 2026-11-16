import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../../shared/ui/brand';
import { AccountControl } from '../../features/auth';
import './application-layout.css';

export function SellerApplicationLayout() {
  return (
    <div className="seller-application-layout">
      <a className="skip-link" href="#main-content" tabIndex={0}>
        Skip to content
      </a>
      <aside className="seller-application-intro">
        <Brand />
        <p className="eyebrow">Seller application</p>
        <h2>Grow your business with TestStore.</h2>
        <p>
          Apply with your store details and follow your manual review status.
        </p>
        <nav aria-label="Application navigation">
          <Link to="/">Back to storefront</Link>
          <Link to="/seller/settings/profile">Seller settings</Link>
          <Link to="/support">Help & support</Link>
        </nav>
        <AccountControl />
      </aside>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
