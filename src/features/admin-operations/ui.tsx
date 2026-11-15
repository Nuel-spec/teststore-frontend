import { Link } from 'react-router-dom';
import { Button } from '../../shared/ui/button';
import { label, ngn } from './contracts';
import type { ReturnRequest } from './contracts';
import { operationError } from './api';
export function OperationNavigation({ id }: { id?: string }) {
  return (
    <nav aria-label="Order operations" className="operation-toolbar">
      <Link to={`/admin/orders${id ? `/${id}` : ''}`}>Orders</Link>
      <Link to={`/admin/delivery${id ? `/${id}` : ''}`}>Delivery</Link>
      <Link to={`/admin/ready-for-pickup${id ? `/${id}` : ''}`}>
        Ready for pickup
      </Link>
      <Link to={`/admin/cancelled${id ? `/${id}` : ''}`}>Cancelled</Link>
      <Link to="/admin/returns">Returns queue</Link>
    </nav>
  );
}
export function ReadError({
  error,
  busy,
  retry,
}: {
  error: unknown;
  busy: boolean;
  retry: () => void;
}) {
  return (
    <section className="operation-card" role="alert">
      <p>{operationError(error)}</p>
      <Button disabled={busy} onClick={retry}>
        Retry operation data
      </Button>
    </section>
  );
}
export function Badge({ value }: { value: string }) {
  return <span className="operation-badge">{label(value)}</span>;
}
export function RequestSummary({ request: r }: { request: ReturnRequest }) {
  return (
    <>
      <h3>
        {label(r.kind)} · {label(r.reason)}
      </h3>
      <p>Request {r.id}</p>
      <p>
        <Badge value={r.status} /> · Version {r.version}
      </p>
      <dl className="operation-details">
        <div>
          <dt>Refund allocation</dt>
          <dd>
            {r.status === 'requested'
              ? 'Not yet allocated'
              : ngn(r.amountMinor)}
          </dd>
        </div>
        <div>
          <dt>Included outbound delivery</dt>
          <dd>{ngn(r.deliveryMinor)}</dd>
        </div>
        <div>
          <dt>Commission reversal</dt>
          <dd>{ngn(r.commissionMinor)}</dd>
        </div>
        <div>
          <dt>Seller net reversal</dt>
          <dd>{ngn(r.sellerNetMinor)}</dd>
        </div>
      </dl>
      <p>
        Allocation and queue status do not prove money was transferred. Only a
        server-reported succeeded state confirms the refund result.
      </p>
    </>
  );
}
