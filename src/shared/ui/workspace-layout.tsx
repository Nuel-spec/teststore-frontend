import { Outlet } from 'react-router-dom';
import { ApplicationBar } from './application-bar';
import { Brand } from './brand';
import { NavigationDrawer } from './navigation-drawer';
import { WorkspaceNavigation } from './workspace-navigation';
import type { NavigationItem } from './workspace-navigation';

export function WorkspaceLayout({
  area,
  items,
}: {
  area: 'Seller' | 'Admin';
  items: readonly NavigationItem[];
}) {
  return (
    <div className="workspace-root">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <ApplicationBar />
      <div className="workspace">
        <aside className="workspace-sidebar" aria-label={`${area} sidebar`}>
          <Brand />
          <p className="sidebar-label">
            {area === 'Admin' ? 'Marketplace admin' : 'Seller workspace'}
          </p>
          <WorkspaceNavigation items={items} label={`${area} navigation`} />
          <div className="sidebar-footer">
            <span className="workspace-avatar" aria-hidden="true">
              {area === 'Admin' ? 'A' : 'S'}
            </span>
            <div>
              <strong>{area} workspace</strong>
              <span>TestStore marketplace</span>
            </div>
          </div>
        </aside>
        <div className="workspace-body">
          <header className="workspace-header">
            <NavigationDrawer label={`${area.toLowerCase()} navigation`}>
              <Brand />
              <WorkspaceNavigation
                items={items}
                label={`${area} mobile navigation`}
              />
            </NavigationDrawer>
            <Brand />
            <span>{area} workspace</span>
          </header>
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
