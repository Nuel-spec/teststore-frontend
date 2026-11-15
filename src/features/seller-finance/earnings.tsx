import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { sellerFinanceApi } from './api';
import { formatMoney, label } from './contracts';
import type { Scope } from './contracts';
import { useFinanceOwner } from './owner';
import { Balances, FinanceError, FinanceLinks, ModeNotice } from './ui';
import './seller-finance.css';

export function SellerOverviewPage() {
  const owner = useFinanceOwner();
  return owner ? (
    <StatementPage
      key={`${owner.scope}-${owner.sellerId}`}
      owner={owner}
      overview
    />
  ) : null;
}
export function SellerEarningsPage() {
  const owner = useFinanceOwner();
  return owner ? (
    <StatementPage key={`${owner.scope}-${owner.sellerId}`} owner={owner} />
  ) : null;
}
function StatementPage({
  owner,
  overview = false,
}: {
  owner: Scope;
  overview?: boolean;
}) {
  const [params] = useSearchParams();
  const after = overview ? undefined : (params.get('after') ?? undefined);
  const valid = !after || z.uuid().safeParse(after).success;
  const query = sellerFinanceApi.useSellerEarningsQuery(
    { ...owner, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const data = query.currentData;
  return (
    <div className="page seller-finance">
      <PageHeader
        title={overview ? 'Seller dashboard' : 'Earnings & payouts'}
        description={
          overview
            ? 'Review your store’s current earnings and manage your next steps.'
            : 'Your NGN statement, source movements and payout allocations.'
        }
        breadcrumbs={[
          { label: 'Seller dashboard', ...(overview ? {} : { to: '/seller' }) },
          ...(!overview ? [{ label: 'Earnings' }] : []),
        ]}
        action={
          <Link className="button button--primary" to="/seller/products/new">
            Add product
          </Link>
        }
      />
      <FinanceLinks />
      {!valid ? (
        <section className="seller-finance-card" role="alert">
          <p>This statement link has an invalid cursor.</p>
          <Link to="/seller/earnings">Back to first statement page</Link>
        </section>
      ) : (
        <>
          {query.isFetching && <p role="status">Loading earnings statement…</p>}
          {query.isError ? (
            <FinanceError
              error={query.error}
              retry={() => void query.refetch()}
              busy={query.isFetching}
            />
          ) : (
            data && (
              <>
                <ModeNotice provider={data.provider} />
                <h2>{overview ? 'Earnings overview' : 'Statement balances'}</h2>
                <Balances statement={data} />
                <div className="seller-finance-toolbar">
                  <Button
                    variant="secondary"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                  >
                    Refresh earnings
                  </Button>
                </div>
                <p>
                  Available earnings are determined by finance eligibility.
                  Delivery and collection have a seven-day hold, and unresolved
                  returns or refunds can extend it. Reservations and approved
                  recovery offsets affect what is available.
                </p>
                {overview ? (
                  <>
                    <section className="seller-finance-card">
                      <h2>Manage your store</h2>
                      <div className="seller-finance-toolbar">
                        <Link to="/seller/products">Products</Link>
                        <Link to="/seller/inventory">Inventory</Link>
                        <Link to="/seller/orders">Seller orders</Link>
                      </div>
                      <p>
                        Open the earnings statement for original sales,
                        commission, refund and recovery records.
                      </p>
                    </section>
                  </>
                ) : (
                  <>
                    <section className="seller-finance-card">
                      <h2>Statement totals</h2>
                      <dl className="seller-finance-details">
                        {[
                          ['Gross item sales', data.grossMinor],
                          ['Original commission', data.commissionMinor],
                          [
                            'Delivery allocation — excluded from earnings',
                            data.deliveryMinor,
                          ],
                          ['Refunded seller net', data.refundedNetMinor],
                          ['Seller fees', data.sellerFeesMinor],
                          [
                            'Outstanding recovery',
                            data.outstandingRecoveryMinor,
                          ],
                          ['Ledger balance', data.ledgerBalanceMinor],
                        ].map(([name, value]) => (
                          <div key={name}>
                            <dt>{name}</dt>
                            <dd>{formatMoney(value!)}</dd>
                          </div>
                        ))}
                      </dl>
                      <p>
                        Totals include all applicable records, independently of
                        this entry page. Ledger balance is not the amount
                        available for payout. Platform policy bears provider
                        fees; seller fees do not represent the provider’s actual
                        costs.
                      </p>
                    </section>
                    <section className="seller-finance-card">
                      <h2>Earnings ledger</h2>
                      <p>
                        Entries are ordered by reference, not date. Signed
                        amounts are source movements, not recalculated balances.
                      </p>
                      <ul className="seller-finance-list">
                        {data.entries.map((entry) => (
                          <li key={entry.id}>
                            <div>
                              <h3>{label(entry.kind)}</h3>
                              <p className="seller-finance-reference">
                                {entry.source}
                              </p>
                              <small className="seller-finance-reference">
                                Entry {entry.id}
                              </small>
                            </div>
                            <dl className="seller-finance-details">
                              <div>
                                <dt>Seller net movement</dt>
                                <dd>{formatMoney(entry.sellerDeltaMinor)}</dd>
                              </div>
                              <div>
                                <dt>Gross item movement</dt>
                                <dd>{formatMoney(entry.grossMinor)}</dd>
                              </div>
                              <div>
                                <dt>Commission movement</dt>
                                <dd>{formatMoney(entry.commissionMinor)}</dd>
                              </div>
                              <div>
                                <dt>Delivery movement</dt>
                                <dd>{formatMoney(entry.deliveryMinor)}</dd>
                              </div>
                              <div>
                                <dt>Recovery movement</dt>
                                <dd>{formatMoney(entry.recoveryDeltaMinor)}</dd>
                              </div>
                            </dl>
                          </li>
                        ))}
                      </ul>
                      {data.entries.length === 0 && (
                        <p>No ledger entries on this page.</p>
                      )}
                      <nav
                        className="seller-finance-toolbar"
                        aria-label="Statement entry pages"
                      >
                        {after && (
                          <Link to="/seller/earnings">
                            First statement page
                          </Link>
                        )}
                        {data.nextCursor && (
                          <Link
                            to={`/seller/earnings?after=${data.nextCursor}`}
                          >
                            Next statement page
                          </Link>
                        )}
                      </nav>
                    </section>
                    <section className="seller-finance-card">
                      <details>
                        <summary>
                          Statement portion balances ({data.portions.length})
                        </summary>
                        {data.portions.length === 0 ? (
                          <p>No paid source portions in this statement.</p>
                        ) : (
                          <ul className="seller-finance-list">
                            {data.portions.map((portion) => (
                              <li key={portion.id}>
                                <div>
                                  <h3 className="seller-finance-reference">
                                    Portion {portion.id}
                                  </h3>
                                  <p>
                                    {portion.eligible
                                      ? 'Eligible under current finance rules'
                                      : 'Held under current finance rules'}
                                  </p>
                                </div>
                                <dl className="seller-finance-details">
                                  <div>
                                    <dt>Available</dt>
                                    <dd>{formatMoney(portion.available)}</dd>
                                  </div>
                                  <div>
                                    <dt>Held</dt>
                                    <dd>{formatMoney(portion.held)}</dd>
                                  </div>
                                  <div>
                                    <dt>Reserved</dt>
                                    <dd>{formatMoney(portion.reserved)}</dd>
                                  </div>
                                  <div>
                                    <dt>Paid allocation</dt>
                                    <dd>{formatMoney(portion.paid)}</dd>
                                  </div>
                                  <div>
                                    <dt>Recovery offset</dt>
                                    <dd>{formatMoney(portion.offset)}</dd>
                                  </div>
                                </dl>
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    </section>
                    <section className="seller-finance-card">
                      <h2>Recovery records</h2>
                      {data.recoveries.length === 0 ? (
                        <p>No recovery records in this statement.</p>
                      ) : (
                        <ul className="seller-finance-list">
                          {data.recoveries.map((recovery) => (
                            <li key={recovery.id}>
                              <div className="seller-finance-reference">
                                Recovery {recovery.id}
                              </div>
                              <dl className="seller-finance-details">
                                <div>
                                  <dt>Target</dt>
                                  <dd>{formatMoney(recovery.targetMinor)}</dd>
                                </div>
                                <div>
                                  <dt>Finance-approved offset</dt>
                                  <dd>{formatMoney(recovery.approvedMinor)}</dd>
                                </div>
                                <div>
                                  <dt>Applied</dt>
                                  <dd>{formatMoney(recovery.appliedMinor)}</dd>
                                </div>
                              </dl>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p>
                        Finance reviews recoveries and approves offsets. No
                        automatic debit or seller wallet is implied.
                      </p>
                    </section>
                  </>
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
