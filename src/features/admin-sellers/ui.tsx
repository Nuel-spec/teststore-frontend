import { Link } from 'react-router-dom';
import { Button } from '../../shared/ui/button';
import { adminSellerError } from './api';
import { statusLabels } from './contracts';
import type { Status } from './contracts';

export function LoadError({
  error,
  retry,
  busy,
}: {
  error: unknown;
  retry: () => void;
  busy: boolean;
}) {
  return (
    <section className="admin-sellers-card" role="alert">
      <p>{adminSellerError(error)}</p>
      <Button variant="secondary" disabled={busy} onClick={retry}>
        Retry application data
      </Button>
    </section>
  );
}
export function SellerNavigation() {
  return (
    <nav className="admin-sellers-toolbar" aria-label="Seller management">
      <Link to="/admin/sellers">All seller applications</Link>
      <Link to="/admin/verification">Application review</Link>
    </nav>
  );
}
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`admin-seller-status admin-seller-status--${status}`}>
      {statusLabels[status]}
    </span>
  );
}
export function IdentityNotice() {
  return (
    <section className="admin-sellers-card">
      <h2>Identity status</h2>
      <p>Not started — identity is not verified.</p>
      <p>
        Identity-provider checks, results and document review are not available.
        Manual marketplace approval is separate and does not verify identity,
        business registration or grant a staff role.
      </p>
    </section>
  );
}
