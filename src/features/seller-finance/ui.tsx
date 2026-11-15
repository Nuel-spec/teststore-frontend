import { Link } from 'react-router-dom';
import { Button } from '../../shared/ui/button';
import { financeError } from './api';
import { formatMoney, providerLabels } from './contracts';
import type { Provider, Statement } from './contracts';

export function FinanceError({
  error,
  retry,
  busy,
}: {
  error: unknown;
  retry: () => void;
  busy: boolean;
}) {
  return (
    <section className="seller-finance-card" role="alert">
      <p>{financeError(error)}</p>
      <Button variant="secondary" disabled={busy} onClick={retry}>
        Retry finance data
      </Button>
    </section>
  );
}
export function ModeNotice({ provider }: { provider: Provider }) {
  return <p className="seller-finance-mode">{providerLabels[provider]}</p>;
}
export function FinanceLinks() {
  return (
    <nav className="seller-finance-toolbar" aria-label="Seller finance">
      <Link to="/seller/earnings">Earnings statement</Link>
      <Link to="/seller/payouts">Payments</Link>
      <Link to="/seller/settings/payment">Payout account</Link>
    </nav>
  );
}
export function Balances({ statement }: { statement: Statement }) {
  return (
    <section aria-label="Earnings balances">
      <dl className="seller-finance-balances">
        {[
          ['Available earnings', statement.availableMinor],
          ['On hold', statement.heldMinor],
          ['Reserved for payouts', statement.reservedMinor],
          ['Paid allocations', statement.paidMinor],
        ].map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{formatMoney(value!)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
