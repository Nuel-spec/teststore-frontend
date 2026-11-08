import { Outlet } from 'react-router-dom';
import { AreaNavigation } from './area-navigation';

export function WorkspaceLayout({ area }: { area: 'Seller' | 'Admin' }) {
  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="workspace-sidebar">
        <a className="brand" href="/">
          TestStore<span> {area}</span>
        </a>
        <AreaNavigation />
      </aside>
      <div className="workspace-body">
        <header className="workspace-header">{area} workspace</header>
        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
