import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useSession } from '../auth';
import { sellerAccessApi } from '../seller-access';
import { displayPrice } from '../catalogue/contracts';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { sellerOrdersApi, orderError } from './api';
import { labels, statuses, nextStatus, statusSchema } from './contracts';
import type { Scope, Portion, Status } from './contracts';
import './seller-orders.css';

export function SellerOrdersPage() {
  const { user } = useSession();
  const access = sellerAccessApi.useSellerCapabilitiesQuery();
  const owner =
    user &&
    access.currentData?.canSell &&
    access.currentData.status === 'approved'
      ? { scope: user.id, sellerId: access.currentData.sellerId }
      : undefined;
  return owner ? (
    <Orders key={`${owner.scope}-${owner.sellerId}`} owner={owner} />
  ) : null;
}
function Orders({ owner }: { owner: Scope }) {
  const { suborderId } = useParams();
  const [params, setParams] = useSearchParams();
  const after = params.get('after') ?? undefined;
  const filter = params.get('status') ?? 'all';
  const valid =
    (!after || z.uuid().safeParse(after).success) &&
    (filter === 'all' || statusSchema.safeParse(filter).success) &&
    (!suborderId || z.uuid().safeParse(suborderId).success);
  const query = sellerOrdersApi.useSellerOrdersQuery(
    { ...owner, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const data = query.currentData;
  const suffix = params.size ? `?${params.toString()}` : '';
  const listPath = `/seller/orders${suffix}`;
  return (
    <div className="page seller-orders">
      <PageHeader
        title={suborderId ? 'Order details' : 'Orders'}
        description="Prepare only the items purchased from your store. Company operations manages delivery and customer pickup."
        breadcrumbs={[
          { label: 'Seller dashboard', to: '/seller' },
          { label: 'Orders', ...(suborderId ? { to: listPath } : {}) },
          ...(suborderId ? [{ label: 'Order details' }] : []),
        ]}
      />
      {!valid ? (
        <section className="seller-orders-card" role="alert">
          <p>This order link has an invalid cursor, status or portion ID.</p>
          <Link to="/seller/orders">Back to first page</Link>
        </section>
      ) : (
        <>
          {query.isFetching && (!suborderId || !data) && (
            <p role="status">Loading current order portions…</p>
          )}
          {query.isError ? (
            <section className="seller-orders-card" role="alert">
              <p>{orderError(query.error)}</p>
              <Button
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                Retry loading
              </Button>
            </section>
          ) : (
            data &&
            (suborderId ? (
              <>
                <Link to={listPath}>Back to seller orders</Link>
                {data.items.find((item) => item.suborderId === suborderId) ? (
                  <PortionDetail
                    key={suborderId}
                    owner={owner}
                    portion={data.items.find(
                      (item) => item.suborderId === suborderId,
                    )!}
                    fetching={query.isFetching}
                    refresh={async () => {
                      await query.refetch().unwrap();
                    }}
                  />
                ) : (
                  <section className="seller-orders-card">
                    <h2>Order portion not on this page</h2>
                    <p>
                      It may be on another page or unavailable to your account.
                      Open it from your seller orders list.
                    </p>
                    <Link to="/seller/orders">Browse seller orders</Link>
                  </section>
                )}
              </>
            ) : (
              <>
                <div className="seller-orders-toolbar">
                  <label htmlFor="seller-order-status">
                    Status on this page
                  </label>
                  <select
                    id="seller-order-status"
                    value={filter}
                    onChange={(event) => {
                      const next = new URLSearchParams(params);
                      if (event.target.value === 'all') next.delete('status');
                      else next.set('status', event.target.value);
                      setParams(next);
                    }}
                  >
                    <option value="all">All statuses</option>
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {labels[status]}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                  >
                    Refresh orders
                  </Button>
                </div>
                <p>
                  Showing paid order portions, up to 50 per page. Status filters
                  apply to this page only; they are not store-wide totals.
                </p>
                <section className="seller-orders-card">
                  <h2>Your order portions</h2>
                  <ul className="seller-orders-list">
                    {data.items
                      .filter(
                        (item) => filter === 'all' || item.status === filter,
                      )
                      .map((item) => (
                        <li key={item.suborderId}>
                          <div>
                            <Link
                              className="seller-orders-id"
                              to={`/seller/orders/${item.suborderId}${suffix}`}
                            >
                              Portion {item.suborderId}
                            </Link>
                            <p>
                              {item.snapshot.items
                                .map(
                                  (line) => `${line.name} × ${line.quantity}`,
                                )
                                .join(', ')}
                            </p>
                            <small>
                              Item subtotal{' '}
                              {displayPrice(item.snapshot.itemsSubtotalMinor)}
                            </small>
                          </div>
                          <StatusBadge status={item.status} />
                        </li>
                      ))}
                  </ul>
                  {!data.items.some(
                    (item) => filter === 'all' || item.status === filter,
                  ) && (
                    <p>
                      {filter === 'all'
                        ? 'No order portions on this page.'
                        : 'No matching order portions on this page. Choose All statuses or check another page.'}
                    </p>
                  )}
                </section>
                <nav
                  className="seller-orders-toolbar"
                  aria-label="Order portion pages"
                >
                  {after && (
                    <Link
                      to={`/seller/orders${filter === 'all' ? '' : `?status=${filter}`}`}
                    >
                      First page
                    </Link>
                  )}
                  {data.nextCursor && (
                    <Link
                      to={`/seller/orders?${new URLSearchParams({ after: data.nextCursor, ...(filter === 'all' ? {} : { status: filter }) })}`}
                    >
                      Next page
                    </Link>
                  )}
                </nav>
              </>
            ))
          )}
        </>
      )}
    </div>
  );
}
function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`seller-order-status seller-order-status--${status}`}>
      {labels[status]}
    </span>
  );
}
function PortionDetail({
  owner,
  portion,
  fetching,
  refresh,
}: {
  owner: Scope;
  portion: Portion;
  fetching: boolean;
  refresh: () => Promise<void>;
}) {
  const [transition] = sellerOrdersApi.useTransitionSellerOrderMutation();
  const [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [reviewVersion, setReviewVersion] = useState<number>();
  const target = nextStatus(portion.status);
  const blocked = busy || fetching || locked || portion.version >= 4294967295;
  async function reload() {
    setBusy(true);
    setReviewVersion(undefined);
    try {
      await refresh();
      setLocked(false);
      setMessage(
        'Current order data loaded. Review the status before making a new change.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(orderError(error));
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!target || blocked || reviewVersion !== portion.version) return;
    setBusy(true);
    setReviewVersion(undefined);
    setMessage('');
    try {
      await transition({
        ...owner,
        id: portion.suborderId,
        body: {
          status: target,
          expectedVersion: portion.version,
          reasonCode: 'seller_ready',
        },
      }).unwrap();
      setLocked(true);
      await refresh();
      setLocked(false);
      setMessage(
        'Preparation status saved. Current order data has been refreshed.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(orderError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="seller-orders-toolbar">
        <StatusBadge status={portion.status} />
        <Button
          variant="secondary"
          disabled={busy || fetching}
          onClick={() => void reload()}
        >
          Refresh order portion
        </Button>
      </div>
      {(busy || fetching) && <p role="status">Updating order data…</p>}
      {message && !busy && !fetching && (
        <div className="seller-orders-card" role={locked ? 'alert' : 'status'}>
          <p>{message}</p>
          {locked && (
            <p>
              Further changes are locked. Refresh and review this order portion
              before starting a new action. Do not blindly repeat a status
              change.
            </p>
          )}
        </div>
      )}
      <div className="seller-orders-grid">
        <section className="seller-orders-card">
          <h2>Purchased items</h2>
          <dl>
            <dt>Portion ID</dt>
            <dd className="seller-orders-id">{portion.suborderId}</dd>
            <dt>Parent order ID</dt>
            <dd className="seller-orders-id">{portion.orderId}</dd>
            <dt>Version</dt>
            <dd>{portion.version}</dd>
          </dl>
          <ul className="seller-orders-list">
            {portion.snapshot.items.map((line) => (
              <li key={line.productId}>
                <div>
                  <h3>{line.name}</h3>
                  <p>
                    Quantity {line.quantity} · Unit price{' '}
                    {displayPrice(line.unitPriceMinor)}
                  </p>
                  <small className="seller-orders-id">
                    Product {line.productId}
                  </small>
                </div>
                <strong>{displayPrice(line.lineTotalMinor)}</strong>
              </li>
            ))}
          </ul>
          <p className="seller-orders-subtotal">
            Item subtotal{' '}
            <strong>{displayPrice(portion.snapshot.itemsSubtotalMinor)}</strong>
          </p>
          <p>Original item prices at checkout, in NGN.</p>
        </section>
        <section className="seller-orders-card">
          <h2>Preparation status</h2>
          <p>
            Only your store’s preparation status can be changed here. Ready for
            handoff means ready for company collection; it does not mean
            customer pickup is ready.
          </p>
          {target && portion.version < 4294967295 ? (
            <>
              {reviewVersion === portion.version ? (
                <div role="group" aria-label="Confirm preparation status">
                  <p>
                    Change from {labels[portion.status]} to {labels[target]}?
                  </p>
                  <p>
                    This updates the server record and may notify the customer.
                  </p>
                  <Button disabled={blocked} onClick={() => void confirm()}>
                    Confirm status change
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setReviewVersion(undefined)}
                  >
                    Keep current status
                  </Button>
                </div>
              ) : (
                <Button
                  disabled={blocked}
                  onClick={() => setReviewVersion(portion.version)}
                >
                  Review change to {labels[target]}
                </Button>
              )}
            </>
          ) : (
            <p>
              {portion.version >= 4294967295
                ? 'This portion has reached its version limit. Contact company operations.'
                : 'No further seller preparation action is available. Company operations records shipping, delivery and customer pickup.'}
            </p>
          )}
        </section>
        <section className="seller-orders-card">
          <h2>Contact details</h2>
          <p>
            Company operations coordinates delivery and customer communication.
            Customer contact details are unavailable in this workspace.
          </p>
        </section>
        <section className="seller-orders-card">
          <h2>Cancellations and returns</h2>
          <p>
            Cancelled portions are read-only. Cancellation decisions, returns,
            inspections and refunds are handled by company operations. Seller
            return records and actions are not available here.
          </p>
        </section>
      </div>
    </>
  );
}
