import { Link } from 'react-router-dom';
import { Icon } from './icon';
import type { ReactNode } from 'react';
import { PageTitle } from './page-title';

export type Breadcrumb = { label: string; to?: string };

export function PageHeader({
  title,
  description,
  eyebrow,
  breadcrumbs = [],
  action,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  breadcrumbs?: Breadcrumb[];
  action?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <PageTitle title={title} />
      {breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb">
          <ol className="breadcrumbs">
            {breadcrumbs.map((item, index) => (
              <li key={`${item.label}-${index}`}>
                {index > 0 && <Icon name="chevron" />}
                {item.to ? (
                  <Link to={item.to}>{item.label}</Link>
                ) : (
                  <span aria-current="page">{item.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="page-heading-row">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1>{title}</h1>
          {description && <p className="page-description">{description}</p>}
        </div>
        {action}
      </div>
    </header>
  );
}
