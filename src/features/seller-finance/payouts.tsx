import { Link, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { sellerFinanceApi } from './api';
import { formatMoney, label } from './contracts';
import type { Payout, Scope } from './contracts';
import { useFinanceOwner } from './owner';
import { FinanceError, FinanceLinks, ModeNotice } from './ui';
import './seller-finance.css';

export function SellerPaymentsPage() {
  const owner = useFinanceOwner(),
    { payoutId } = useParams();
  return owner ? (
    payoutId ? (
      <PayoutDetail
        key={`${owner.scope}-${payoutId}`}
        owner={owner}
        id={payoutId}
      />
    ) : (
      <PayoutList key={`${owner.scope}-${owner.sellerId}`} owner={owner} />
    )
  ) : null;
}
function PayoutList({ owner }: { owner: Scope }) {
  const [params] = useSearchParams();
  const after = params.get('after') ?? undefined,
    valid = !after || z.uuid().safeParse(after).success;
  const query = sellerFinanceApi.useSellerPayoutsQuery(
    { ...owner, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  return (
    <div className="page seller-finance">
      <PageHeader
        title="Payments"
        description="Review company-managed payouts and their reconciliation status."
        breadcrumbs={[
          { label: 'Seller dashboard', to: '/seller' },
          { label: 'Payments' },
        ]}
      />
      <FinanceLinks />
      {!valid ? (
        <section className="seller-finance-card" role="alert">
          <p>This payout link has an invalid cursor.</p>
          <Link to="/seller/payouts">Back to payments</Link>
        </section>
      ) : (
        <>
          {query.isFetching && <p role="status">Loading payouts…</p>}
          {query.isError ? (
            <FinanceError
              error={query.error}
              busy={query.isFetching}
              retry={() => void query.refetch()}
            />
          ) : (
            query.currentData && (
              <section className="seller-finance-card">
                <h2>Your payouts</h2>
                <p>
                  Records are ordered by reference, not date. Company
                  administration requests payouts and a different finance user
                  approves them.
                </p>
                <Button
                  variant="secondary"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  Refresh payouts
                </Button>
                <ul className="seller-finance-list">
                  {query.currentData.items.map((item) => (
                    <li key={item.id}>
                      <div>
                        <Link
                          className="seller-finance-reference"
                          to={`/seller/payouts/${item.id}${after ? `?after=${after}` : ''}`}
                        >
                          {item.reference}
                        </Link>
                        <ModeNotice provider={item.provider} />
                        <p>Status: {label(item.status)}</p>
                      </div>
                      <div>
                        <strong>{formatMoney(item.amountMinor)}</strong>
                        <Accounting payout={item} />
                      </div>
                    </li>
                  ))}
                </ul>
                {query.currentData.items.length === 0 && (
                  <p>No payouts on this page.</p>
                )}
                <nav
                  className="seller-finance-toolbar"
                  aria-label="Payout pages"
                >
                  {after && <Link to="/seller/payouts">First payout page</Link>}
                  {query.currentData.nextCursor && (
                    <Link
                      to={`/seller/payouts?after=${query.currentData.nextCursor}`}
                    >
                      Next payout page
                    </Link>
                  )}
                </nav>
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
function Accounting({ payout }: { payout: Payout }) {
  return (
    <div>
      <p>
        {payout.submitted
          ? 'Transfer submission recorded'
          : 'Not submitted for transfer'}
      </p>
      <p>
        {payout.settled
          ? 'Paid accounting recorded'
          : 'No paid accounting recorded'}
      </p>
      <p>
        {payout.restored
          ? 'Accounting restoration recorded — check current earnings for availability'
          : 'No accounting restoration recorded'}
      </p>
      {payout.status === 'review' && (
        <p>
          Finance review required. The accounting flags above remain
          authoritative.
        </p>
      )}
    </div>
  );
}
function PayoutDetail({ owner, id }: { owner: Scope; id: string }) {
  const [params] = useSearchParams();
  const after = params.get('after'),
    valid =
      z.uuid().safeParse(id).success &&
      (!after || z.uuid().safeParse(after).success);
  const query = sellerFinanceApi.useSellerPayoutQuery(
    { ...owner, id },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const payout = query.currentData;
  const reviewReasons: Record<string, string> = {
    ELIGIBILITY_CHANGED: 'Source eligibility changed',
    PROVIDER_UNRESOLVED: 'Provider outcome remains unresolved',
    PROVIDER_DETAILS_MISMATCH: 'Provider details need investigation',
    PROVIDER_STATUS_REVIEW: 'Provider status needs investigation',
  };
  return (
    <div className="page seller-finance">
      <PageHeader
        title="Payment status"
        description="A payout record and its retained reconciliation evidence."
        breadcrumbs={[
          { label: 'Seller dashboard', to: '/seller' },
          {
            label: 'Payments',
            to: `/seller/payouts${after ? `?after=${after}` : ''}`,
          },
          { label: 'Payment status' },
        ]}
      />
      <FinanceLinks />
      {!valid ? (
        <section className="seller-finance-card" role="alert">
          <p>This payout record link is invalid.</p>
          <Link to="/seller/payouts">Back to payments</Link>
        </section>
      ) : (
        <>
          {query.isFetching && <p role="status">Loading payout record…</p>}
          {query.isError ? (
            <FinanceError
              error={query.error}
              retry={() => void query.refetch()}
              busy={query.isFetching}
            />
          ) : (
            payout && (
              <section className="seller-finance-card">
                <h2>Payout record</h2>
                <ModeNotice provider={payout.provider} />
                <h3>{formatMoney(payout.amountMinor)}</h3>
                <p>Status: {label(payout.status)}</p>
                <Accounting payout={payout} />
                {payout.reviewReason && (
                  <p>
                    Review reason:{' '}
                    {reviewReasons[payout.reviewReason] ??
                      'Finance investigation required'}
                  </p>
                )}
                <dl className="seller-finance-details">
                  <div>
                    <dt>Reference</dt>
                    <dd className="seller-finance-reference">
                      {payout.reference}
                    </dd>
                  </div>
                  <div>
                    <dt>Payout ID</dt>
                    <dd className="seller-finance-reference">{payout.id}</dd>
                  </div>
                  <div>
                    <dt>Bank record ID</dt>
                    <dd className="seller-finance-reference">
                      {payout.bankId}
                    </dd>
                  </div>
                  <div>
                    <dt>Version</dt>
                    <dd>{payout.version}</dd>
                  </div>
                </dl>
                <Button
                  variant="secondary"
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  Refresh payout status
                </Button>
                <h3>Recorded events</h3>
                <ol>
                  {payout.events.map((event, index) => (
                    <li key={`${event.event}-${index}`}>
                      {label(event.event)}
                    </li>
                  ))}
                </ol>
                {payout.events.length === 0 && (
                  <p>No audit events were returned.</p>
                )}
                <p>
                  Up to 100 events are returned in recorded order. Company
                  finance handles reconciliation and review; this page does not
                  initiate or retry transfers.
                </p>
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
