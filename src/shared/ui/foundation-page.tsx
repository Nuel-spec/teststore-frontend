import { Badge } from './badge';
import { Card } from './card';

export function FoundationPage({ area }: { area: string }) {
  return (
    <div className="page">
      <Badge tone="success">M00 · Project foundation</Badge>
      <h1>{area}</h1>
      <p className="page-description">
        A shared foundation for the TestStore marketplace.
      </p>
      <Card>
        <h2>Ready for the next milestone</h2>
        <p>
          This application shell establishes navigation, layout, and shared
          visual foundations. Features will follow after milestone review.
        </p>
      </Card>
    </div>
  );
}
