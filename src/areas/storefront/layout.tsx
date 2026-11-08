import { Outlet } from 'react-router-dom';
import { AreaNavigation } from '../../shared/ui/area-navigation';

export function StorefrontLayout() {
  return (
    <div className="storefront">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="announcement">Welcome to TestStore</div>
      <header className="storefront-header">
        <a className="brand" href="/">
          TestStore
        </a>
        <AreaNavigation />
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="storefront-footer">
        <strong>TestStore</strong>
        <p>Great products, closer to home.</p>
      </footer>
    </div>
  );
}
