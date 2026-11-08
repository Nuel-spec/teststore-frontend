import { Link } from 'react-router-dom';
import { PageHeader } from './page-header';
import { Card } from './card';
import { EmptyState } from './empty-state';
import type { IconName } from './icon';

export function SectionPage({
  title,
  area,
  homeTo,
  icon = 'box',
}: {
  title: string;
  area: string;
  homeTo: string;
  icon?: IconName;
}) {
  return (
    <div className="page">
      <PageHeader
        title={title}
        description={`Your ${area.toLowerCase()} space for ${title.toLowerCase()}.`}
        breadcrumbs={[{ label: area, to: homeTo }, { label: title }]}
      />
      <Card>
        <EmptyState
          icon={icon}
          title={`Coming soon: ${title}`}
          description="This section is taking shape. Check back as more of TestStore becomes available."
          action={
            <Link className="button button--secondary" to={homeTo}>
              Back to {area.toLowerCase()}
            </Link>
          }
        />
      </Card>
    </div>
  );
}
