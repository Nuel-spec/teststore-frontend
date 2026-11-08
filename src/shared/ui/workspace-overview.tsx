import { Link } from 'react-router-dom';
import { PageHeader } from './page-header';
import { Icon } from './icon';
import { Notice } from './notice';
import type { NavigationItem } from './workspace-navigation';

export function WorkspaceOverview({
  area,
  items,
}: {
  area: 'Seller' | 'Admin';
  items: readonly NavigationItem[];
}) {
  return (
    <div className="page workspace-page">
      <PageHeader
        title={`${area} dashboard`}
        eyebrow={
          area === 'Seller'
            ? 'Your store, in one place'
            : 'Marketplace workspace'
        }
        description={
          area === 'Seller'
            ? 'A little more space to focus on your business.'
            : 'A clear view of every part of TestStore.'
        }
      />
      <Notice>
        <strong>Welcome to your workspace</strong>
        <p>
          Explore the sections below. Store and marketplace tools are coming
          soon.
        </p>
      </Notice>
      <section aria-labelledby="workspace-sections-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Make yourself at home</p>
            <h2 id="workspace-sections-title">
              {area === 'Seller'
                ? 'Your store essentials'
                : 'Around the marketplace'}
            </h2>
          </div>
          <span className="quiet-label">
            {area === 'Seller' ? 'Seller workspace' : 'Administrator workspace'}
          </span>
        </div>
        <div className="workspace-tiles">
          {items.slice(1).map((item) => (
            <Link className="workspace-tile" to={item.to} key={item.to}>
              <span className="tile-icon">
                <Icon name={item.icon} />
              </span>
              <div>
                <h3>{item.label}</h3>
                <p>Open {item.label.toLowerCase()}</p>
              </div>
              <Icon name="arrow" />
            </Link>
          ))}
        </div>
      </section>
      <div className="workspace-footnote">
        <span className="status-dot" />
        TestStore · Built for everyday business
      </div>
    </div>
  );
}
