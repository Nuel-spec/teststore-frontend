import { useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useBasketScope } from '../basket';
import { useSession } from '../auth';
import { checkoutApi, CheckoutReceipt, checkoutError } from '../checkout';
import { displayPrice } from '../catalogue/contracts';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { ordersApi } from './api';
import { statusLabel } from './contracts';
import './orders.css';

const lookupSchema = z.object({
  id: z
    .string()
    .trim()
    .uuid('Enter the order UUID from your confirmation or receipt.'),
});
export function OrdersPage() {
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof lookupSchema>>({
    resolver: zodResolver(lookupSchema),
  });
  return (
    <div className="store-container orders-page">
      <PageHeader
        title="Your orders"
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Orders' }]}
      />
      <section className="order-card">
        <h2>Find an order</h2>
        <p>
          Enter the order ID from your confirmation or receipt. Sign in with the
          account that placed the order.
        </p>
        <form
          className="order-lookup"
          noValidate
          onSubmit={form.handleSubmit(
            ({ id }) => void navigate(`/orders/${id}`),
          )}
        >
          <Field
            label="Order ID"
            {...form.register('id')}
            error={form.formState.errors.id?.message}
          />
          <Button type="submit">View order</Button>
        </form>
        <p>
          Full order history is not available yet. You can look up a known
          order, but this page cannot list all your purchases.
        </p>
        <p>
          Guest orders can be opened from their confirmation link only while the
          original page session remains active. Reloading ends guest access.
        </p>
      </section>
    </div>
  );
}
export function OrderPage() {
  const { id = '' } = useParams(),
    [params] = useSearchParams();
  const account = useBasketScope();
  const scope = params.get('guest') === '1' ? 'guest' : account;
  return <OrderDetails key={`${id}:${scope}`} id={id} scope={scope} />;
}
function OrderDetails({ id, scope }: { id: string; scope: string }) {
  const session = useSession(),
    owner = { id, scope };
  const blocked = ['checking', 'forbidden', 'session-unavailable'].includes(
    scope,
  );
  const valid = z.uuid().safeParse(id).success;
  const order = checkoutApi.useCheckoutOrderQuery(owner, {
    skip: blocked || !valid,
    refetchOnMountOrArgChange: true,
  });
  const progress = ordersApi.useOrderProgressQuery(owner, {
    skip: blocked || !valid || !order.currentData || order.isError,
    refetchOnMountOrArgChange: true,
  });
  const [receipt, setReceipt] = useState(false);
  const data = order.currentData;
  const tracking = progress.isError ? undefined : progress.currentData;
  const detailPath = `/orders/${id}${scope === 'guest' ? '?guest=1' : ''}`;
  return (
    <div className="store-container orders-page">
      <PageHeader
        title="Order details"
        breadcrumbs={[{ label: 'Orders', to: '/orders' }, { label: id }]}
      />
      {scope === 'guest' && (
        <p className="order-note">
          Guest access lasts for this page session. Keep the original tab open;
          refreshing ends access.
        </p>
      )}
      {!valid ? (
        <p role="alert">Enter a valid order ID.</p>
      ) : blocked ? (
        <section className="order-card">
          {scope === 'session-unavailable' ? (
            <Button onClick={session.retryAccount}>Retry account</Button>
          ) : (
            <p>
              {scope === 'checking'
                ? 'Checking your account…'
                : 'Use the customer account that owns this order.'}
            </p>
          )}
        </section>
      ) : order.isLoading ? (
        <p role="status">Loading order…</p>
      ) : order.isError || !data ? (
        <section className="order-card" role="alert">
          <p>{checkoutError(order.error)}</p>
          <Button onClick={() => void order.refetch()}>Retry order</Button>
          <p>
            <Link to={`/login?returnTo=${encodeURIComponent(detailPath)}`}>
              Sign in to view an account order
            </Link>
          </p>
        </section>
      ) : (
        <>
          <div className="order-actions">
            <p className="order-id">Order {data.id}</p>
            <Button
              variant="secondary"
              disabled={order.isFetching || progress.isFetching}
              onClick={() => {
                void order.refetch();
                if (!progress.isUninitialized) void progress.refetch();
              }}
            >
              Refresh order
            </Button>
            <Link
              to={`/checkout/orders/${id}${scope === 'guest' ? '?guest=1' : ''}`}
            >
              Payment & cancellation
            </Link>
          </div>
          <div className="order-layout">
            <div>
              <section className="order-card">
                <h2>{statusLabel(tracking?.status ?? data.status)}</h2>
                <p>Placed {new Date(data.createdAt).toLocaleString()}</p>
                {progress.isFetching && (
                  <p role="status">Checking fulfilment…</p>
                )}
                {progress.isError && (
                  <div role="alert">
                    <p>
                      Fulfilment details could not be loaded. Payment status:{' '}
                      {statusLabel(data.status)}. Delivery progress is
                      unavailable.
                    </p>
                    <Button onClick={() => void progress.refetch()}>
                      Retry tracking
                    </Button>
                  </div>
                )}
                {tracking?.portions.map((portion, index) => (
                  <article className="order-portion" key={portion.suborderId}>
                    <h3>
                      Portion {index + 1} · {statusLabel(portion.status)}
                    </h3>
                    {portion.estimate && <p>{portion.estimate}</p>}
                    {portion.completedAt && (
                      <p>
                        Completed{' '}
                        {new Date(portion.completedAt).toLocaleString()}
                      </p>
                    )}
                    <ol
                      className="order-timeline"
                      aria-label={`Progress for portion ${index + 1}`}
                    >
                      {(data.fulfilment.kind === 'pickup'
                        ? [
                            'paid',
                            'processing',
                            'ready_for_handoff',
                            'ready_for_pickup',
                            'collected',
                          ]
                        : [
                            'paid',
                            'processing',
                            'ready_for_handoff',
                            'shipped',
                            'delivered',
                          ]
                      ).map((step) => (
                        <li
                          key={step}
                          aria-current={
                            step === portion.status ? 'step' : undefined
                          }
                        >
                          {statusLabel(step)}
                          {step === 'ready_for_handoff' ? ' (optional)' : ''}
                        </li>
                      ))}
                    </ol>
                  </article>
                ))}
                {!progress.isFetching &&
                  !progress.isError &&
                  tracking?.portions.length === 0 && (
                    <p>There are no fulfilment updates for this order.</p>
                  )}
              </section>
              <section className="order-card">
                <h2>Items</h2>
                <ul className="order-items">
                  {data.quoteSnapshot.items.map((item) => (
                    <li key={item.productId}>
                      <span>
                        {item.name}
                        <small>Quantity {item.quantity}</small>
                      </span>
                      <strong>{displayPrice(item.lineTotalMinor)}</strong>
                    </li>
                  ))}
                </ul>
              </section>
              {tracking?.events.length ? (
                <section className="order-card">
                  <h2>Recorded updates</h2>
                  <p>Showing up to 200 recorded updates.</p>
                  <ol>
                    {tracking.events.map((event, index) => (
                      <li key={`${event.createdAt}:${index}`}>
                        {statusLabel(event.event)} ·{' '}
                        <time dateTime={event.createdAt}>
                          {new Date(event.createdAt).toLocaleString()}
                        </time>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
            </div>
            <aside>
              <section className="order-card">
                <h2>
                  {data.fulfilment.kind === 'pickup'
                    ? 'Pickup details'
                    : 'Delivery details'}
                </h2>
                <p>{data.fulfilment.name}</p>
                {typeof data.fulfilment.address === 'object' &&
                data.fulfilment.address ? (
                  <address>
                    {data.fulfilment.address.recipient}
                    <br />
                    {data.fulfilment.address.line1}{' '}
                    {data.fulfilment.address.line2}
                    <br />
                    {data.fulfilment.address.city},{' '}
                    {data.fulfilment.address.state}
                    <br />
                    {data.fulfilment.address.phone}
                  </address>
                ) : (
                  <p>{data.fulfilment.address}</p>
                )}
              </section>
              <section className="order-card">
                <h2>Payment summary</h2>
                <dl>
                  <dt>Items</dt>
                  <dd>{displayPrice(data.itemsSubtotalMinor)}</dd>
                  <dt>Delivery</dt>
                  <dd>{displayPrice(data.deliveryFeeMinor)}</dd>
                  <dt>Order total</dt>
                  <dd>{displayPrice(data.totalMinor)}</dd>
                </dl>
                <p>{statusLabel(data.status)}</p>
                {data.status === 'paid' && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => setReceipt(true)}
                    >
                      View receipt
                    </Button>
                    {receipt && <CheckoutReceipt owner={owner} />}
                  </>
                )}
              </section>
              <section className="order-card">
                <h2>Need support?</h2>
                <p>
                  Contact company support for order questions. Sign-in is
                  required for messaging; guest order credentials do not grant
                  chat access.
                </p>
                <Link className="button button--primary" to="/support">
                  Chat with support
                </Link>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
