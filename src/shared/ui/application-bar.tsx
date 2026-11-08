import { AreaNavigation } from './area-navigation';

export function ApplicationBar() {
  return (
    <div className="application-bar">
      <span className="application-bar-label">
        <span className="status-dot" />
        TestStore
      </span>
      <AreaNavigation />
      <span className="application-location">Lagos, Nigeria</span>
    </div>
  );
}
