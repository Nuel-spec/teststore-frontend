import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useBasketScope } from '../basket';
import { useSession } from '../auth';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { checkoutApi } from './api';
import { CheckoutSummary } from './summary';
import { checkoutError } from './errors';
import type { OrderOwner, Payment } from './contracts';
import './checkout.css';

/** Reject protocol/script URLs and URLs for unrelated hosts, even if returned by an API. */
function hostedUrl(payment: Payment | undefined) {
  if (!payment || payment.provider === 'fake' || !payment.authorizationUrl)
    return undefined;
  try {
    const url = new URL(payment.authorizationUrl);
    return url.protocol === 'https:' &&
      url.hostname === 'checkout.paystack.com' &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
function Receipt({ owner }: { owner: OrderOwner }) {
  const receipt = checkoutApi.useCheckoutReceiptQuery(owner);
  if (receipt.isLoading) return <p role="status">Loading receipt…</p>;
  if (!receipt.data || receipt.isError)
    return (
      <div role="alert">
        <p>{checkoutError(receipt.error)}</p>
        <Button onClick={() => void receipt.refetch()}>Retry receipt</Button>
      </div>
    );
  return (
    <>
      {receipt.data.provider !== 'paystack_live' && (
        <p role="status">
          {receipt.data.provider === 'fake'
            ? 'FAKE receipt: synthetic payment only; no money transferred.'
            : 'TEST receipt: not evidence of a live payment.'}
        </p>
      )}
      <p>
        <a
          className="button button--secondary"
          href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({ data: receipt.data }, null, 2))}`}
          download={`receipt-${owner.id}.json`}
        >
          Download JSON receipt
        </a>
      </p>
    </>
  );
}
export function CheckoutOrderPage() {
  const { id = '' } = useParams();
  const scope = useBasketScope();
  const [params] = useSearchParams();
  return (
    <OrderFlow
      key={`${scope}:${id}:${params.get('guest')}`}
      owner={{ id, scope: params.get('guest') === '1' ? 'guest' : scope }}
      callbackReference={params.get('reference') ?? params.get('trxref') ?? ''}
    />
  );
}
function OrderFlow({
  owner,
  callbackReference,
}: {
  owner: OrderOwner;
  callbackReference: string;
}) {
  const session = useSession();
  const blocked = ['checking', 'forbidden', 'session-unavailable'].includes(
    owner.scope,
  );
  const order = checkoutApi.useCheckoutOrderQuery(owner, {
    skip: blocked || !z.uuid().safeParse(owner.id).success,
    refetchOnMountOrArgChange: true,
  });
  const [initialize, initialized] = checkoutApi.useInitializePaymentMutation();
  const [verify, verified] = checkoutApi.useVerifyPaymentMutation();
  const [cancel, cancelled] = checkoutApi.useCancelCheckoutOrderMutation();
  const [email, setEmail] = useState('');
  const [attemptedEmail, setAttemptedEmail] = useState<string>();
  const [reference, setReference] = useState(callbackReference);
  const [message, setMessage] = useState('');
  const payment = verified.data ?? initialized.data;
  const paid = order.data?.status === 'paid';
  const review = payment?.status === 'review';
  const pending = order.data?.status === 'pending_payment';
  const busy =
    initialized.isLoading ||
    verified.isLoading ||
    cancelled.isLoading ||
    order.isFetching;
  const url = hostedUrl(payment);
  async function initializePayment() {
    const normalized = attemptedEmail ?? email.trim().toLowerCase();
    if (
      owner.scope === 'guest' &&
      !z.email().max(254).safeParse(normalized).success
    ) {
      setMessage('Enter a valid email address for your receipt.');
      return;
    }
    setAttemptedEmail(normalized);
    setMessage('');
    try {
      const result = await initialize({
        ...owner,
        ...(owner.scope === 'guest' ? { email: normalized } : {}),
      }).unwrap();
      setReference(result.reference);
    } catch (error) {
      setMessage(checkoutError(error));
    }
  }
  return (
    <div className="store-container checkout-page">
      <PageHeader
        title="Payment"
        breadcrumbs={[{ label: 'Basket', to: '/basket' }, { label: 'Payment' }]}
      />
      {owner.scope === 'guest' && (
        <p className="checkout-note">
          Keep this page open. Refreshing ends guest order access. Guest orders
          are separate from account orders.
        </p>
      )}
      <p className="checkout-id">Order {owner.id}</p>
      {blocked ? (
        <section className="checkout-card">
          {owner.scope === 'session-unavailable' ? (
            <Button onClick={session.retryAccount}>Retry account</Button>
          ) : (
            <>
              <p>Sign in with the customer account that placed this order.</p>
              <Link
                to={`/login?returnTo=${encodeURIComponent(`/checkout/orders/${owner.id}`)}`}
              >
                Sign in
              </Link>
            </>
          )}
        </section>
      ) : order.isLoading ? (
        <p role="status">Loading order…</p>
      ) : !order.data || order.isError ? (
        <section className="checkout-card" role="alert">
          <p>{checkoutError(order.error)}</p>
          {order.isUninitialized ? null : (
            <Button onClick={() => void order.refetch()}>Retry order</Button>
          )}
          <p>
            <Link
              to={`/login?returnTo=${encodeURIComponent(`/checkout/orders/${owner.id}`)}`}
            >
              Sign in to recover an account order
            </Link>
          </p>
        </section>
      ) : (
        <div className="checkout-layout">
          <section className="checkout-card checkout-payment">
            <p className="checkout-eyebrow">
              {paid
                ? 'Payment confirmed by server'
                : review
                  ? 'Payment needs review'
                  : pending
                    ? 'Payment verification required'
                    : `Order ${order.data.status}`}
            </p>
            <h2>
              {paid
                ? payment?.provider === 'fake'
                  ? 'Test payment confirmed'
                  : 'Payment confirmed'
                : review
                  ? 'Your payment needs support review'
                  : pending
                    ? 'Complete your payment'
                    : 'This order is closed'}
            </h2>
            {payment && payment.provider !== 'paystack_live' && (
              <div className="checkout-note" role="status">
                {payment.provider === 'fake'
                  ? 'FAKE provider: synthetic payment only. No money is transferred. The example.invalid payment page cannot be opened.'
                  : 'Paystack TEST mode: this is not a live payment.'}
              </div>
            )}
            {paid ? (
              <>
                <p>Your order is marked paid by the backend.</p>
                <Receipt owner={owner} />
              </>
            ) : (
              <>
                <p>
                  No payment is confirmed. Returning from a payment page or a
                  success redirect does not mark an order paid.
                </p>
                {review && (
                  <p role="alert">
                    Contact support with your order ID and payment reference. Do
                    not pay again.
                  </p>
                )}
                {pending && (
                  <p>
                    Reservation expires{' '}
                    {new Date(order.data.expiresAt).toLocaleString()}. The
                    server checks expiry before confirming payment.
                  </p>
                )}
                {!pending && (
                  <p>
                    Do not use an earlier payment link. Stock was released;
                    items are not restored to your basket. If you already paid,
                    check the reference below or contact support.
                  </p>
                )}
                {pending && !review && !payment && (
                  <>
                    {owner.scope === 'guest' && (
                      <Field
                        label="Email for payment receipt"
                        type="email"
                        autoComplete="email"
                        value={email}
                        disabled={attemptedEmail !== undefined || busy}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    )}
                    <Button
                      disabled={busy}
                      onClick={() => void initializePayment()}
                    >
                      {initialized.isLoading
                        ? 'Preparing payment…'
                        : attemptedEmail !== undefined
                          ? 'Recover same payment attempt'
                          : 'Prepare online payment'}
                    </Button>
                  </>
                )}
                {payment && (
                  <>
                    <p>
                      Reference:{' '}
                      <strong className="checkout-id">
                        {payment.reference}
                      </strong>
                    </p>
                    {pending && payment.status === 'pending' && url && (
                      <p>
                        <a
                          className="button button--primary"
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                        >
                          Open secure Paystack payment
                        </a>
                      </p>
                    )}
                    {pending &&
                      !review &&
                      !url &&
                      payment.provider !== 'fake' && (
                        <p role="status">
                          A hosted payment page is not available. Check status;
                          do not create another payment attempt.
                        </p>
                      )}
                  </>
                )}
                <form
                  noValidate
                  className="checkout-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!/^[A-Za-z0-9.=-]{8,80}$/.test(reference)) {
                      setMessage('Enter a valid payment reference.');
                      return;
                    }
                    setMessage('');
                    void verify({ ...owner, reference })
                      .unwrap()
                      .then(() => undefined)
                      .catch((error: unknown) =>
                        setMessage(checkoutError(error)),
                      );
                  }}
                >
                  <Field
                    label="Payment reference"
                    value={reference}
                    disabled={busy || Boolean(payment)}
                    onChange={(event) => setReference(event.target.value)}
                  />
                  <Button type="submit" disabled={busy || review}>
                    {verified.isLoading
                      ? 'Checking payment…'
                      : 'Check payment status'}
                  </Button>
                </form>
                {payment?.status === 'pending' ||
                payment?.status === 'initializing' ? (
                  <p role="status">
                    Payment remains pending. Check again after completing hosted
                    payment; do not pay twice.
                  </p>
                ) : null}
                {pending && !review && (
                  <details>
                    <summary>Cancel this unpaid order</summary>
                    <p>
                      Cancellation releases the stock. Your basket is not
                      restored. An old hosted payment link may still open; do
                      not pay it.
                    </p>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setMessage('');
                        void cancel({
                          ...owner,
                          expectedVersion: order.data.version,
                        })
                          .unwrap()
                          .then(() => undefined)
                          .catch((error: unknown) =>
                            setMessage(
                              `${checkoutError(error)} Refresh the order before any further cancellation.`,
                            ),
                          );
                      }}
                    >
                      Confirm cancellation
                    </Button>
                  </details>
                )}
              </>
            )}
            {message && <p role="alert">{message}</p>}
            <div className="checkout-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void order.refetch()}
              >
                Refresh order status
              </Button>
              <Link to="/shop">Continue shopping</Link>
            </div>
          </section>
          <CheckoutSummary quote={order.data.quoteSnapshot} />
        </div>
      )}
    </div>
  );
}
