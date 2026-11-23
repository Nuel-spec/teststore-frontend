import { Outlet } from 'react-router-dom';
import { Brand } from './brand';
import { NavigationDrawer } from './navigation-drawer';
import { WorkspaceNavigation } from './workspace-navigation';
import type { NavigationItem } from './workspace-navigation';
import type { ReactNode } from 'react';

export function WorkspaceLayout({
  area,
  items,
  account,
}: {
  area: 'Seller' | 'Admin' | 'Finance' | 'Support';
  items: readonly NavigationItem[];
  account?: ReactNode;
}) {
  return (
    <div className="workspace-root">
      <a className="skip-link" href="#main-content" tabIndex={0}>
        Skip to content
      </a>
      <div className="workspace">
        <aside className="workspace-sidebar" aria-label={`${area} sidebar`}>
          <Brand />
          <p className="sidebar-label">
            {area === 'Admin'
              ? 'Marketplace admin'
              : area === 'Finance'
                ? 'Finance operations'
                : area === 'Support'
                  ? 'Support operations'
                  : 'Seller workspace'}
          </p>
          <WorkspaceNavigation items={items} label={`${area} navigation`} />
          <div className="sidebar-footer">
            <span className="workspace-avatar" aria-hidden="true">
              {area === 'Admin' ? 'A' : area === 'Finance' ? 'F' : 'S'}
            </span>
            <div>
              <strong>{area} workspace</strong>
              <span>TestStore marketplace</span>
            </div>
          </div>
          {account}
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
            {account}
          </header>
          <main id="main-content" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
