import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { basketApi, useBasketScope } from '../basket';
import { useSession } from '../auth';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { displayPrice } from '../catalogue/contracts';
import { uncertainChange } from '../basket/errors';
import { checkoutApi } from './api';
import type { Address, QuoteInput, OrderInput } from './contracts';
import { checkoutError } from './errors';
import { AddressForm } from './address-form';
import { CheckoutSummary } from './summary';
import './checkout.css';

export function CheckoutPage() {
  const scope = useBasketScope();
  // Remount all local intents when the authenticated owner changes.
  return <CheckoutFlow key={scope} scope={scope} />;
}
function CheckoutFlow({ scope }: { scope: string }) {
  const session = useSession(),
    navigate = useNavigate();
  const blocked = ['checking', 'forbidden', 'session-unavailable'].includes(
    scope,
  );
  const basket = basketApi.useBasketQuery(scope, {
    skip: blocked,
    refetchOnMountOrArgChange: true,
  });
  const options = checkoutApi.useCheckoutOptionsQuery(undefined, {
    skip: blocked,
    refetchOnMountOrArgChange: true,
  });
  const [optionId, setOptionId] = useState('');
  const [quoteIntent, setQuoteIntent] = useState<QuoteInput>();
  const [orderIntent, setOrderIntent] = useState<OrderInput>();
  const [quoteRequest, quote] = checkoutApi.useCreateQuoteMutation();
  const [orderRequest, order] = checkoutApi.useCreateOrderMutation();
  const [message, setMessage] = useState('');
  const [uncertainQuote, setUncertainQuote] = useState(false);
  const [uncertainOrder, setUncertainOrder] = useState(false);
  const [orderRejected, setOrderRejected] = useState(false);
  const [recoveredOrder, setRecoveredOrder] = useState<{ id: string }>();
  const option = options.data?.options.find((item) => item.id === optionId);
  const busy = quote.isLoading || order.isLoading;
  async function requestQuote(address?: Address, prepared?: QuoteInput) {
    if (!basket.data || !option) return;
    const intent = prepared ?? {
      scope,
      key: crypto.randomUUID(),
      basketId: basket.data.id,
      expectedVersion: basket.data.version,
      optionId: option.id,
      ...(address ? { address } : {}),
    };
    setQuoteIntent(intent);
    setMessage('');
    try {
      await quoteRequest(intent).unwrap();
      setUncertainQuote(false);
    } catch (error) {
      setUncertainQuote(uncertainChange(error));
      setMessage(checkoutError(error));
    }
  }
  async function placeOrder() {
    if (!quote.data) return;
    const intent = orderIntent ?? {
      scope,
      key: crypto.randomUUID(),
      basketId: quote.data.basketId,
      quoteId: quote.data.id,
    };
    setOrderIntent(intent);
    setMessage('');
    try {
      const created = await orderRequest(intent).unwrap();
      setRecoveredOrder(created);
      // Always navigate to a fresh GET: creation replays can contain historical pending status.
      void navigate(
        `/checkout/orders/${created.id}${scope === 'guest' ? '?guest=1' : ''}`,
      );
    } catch (error) {
      setUncertainOrder(uncertainChange(error));
      setOrderRejected(!uncertainChange(error));
      setMessage(checkoutError(error));
    }
  }
  return (
    <div className="store-container checkout-page">
      <PageHeader
        title="Checkout"
        breadcrumbs={[
          { label: 'Basket', to: '/basket' },
          { label: 'Checkout' },
        ]}
      />
      <ol className="checkout-steps" aria-label="Checkout progress">
        <li aria-current={!quote.data ? 'step' : undefined}>
          1 · Details & delivery
        </li>
        <li aria-current={quote.data ? 'step' : undefined}>2 · Review quote</li>
        <li>3 · Payment</li>
      </ol>
      {scope === 'guest' && (
        <p className="checkout-note">
          Guest checkout access lasts for this page session. Refreshing ends
          access to your guest basket and order.{' '}
          <Link to="/login?returnTo=%2Fbasket">Sign in</Link> and explicitly
          transfer your basket to keep access across visits. Keep the payment
          page open while completing payment.
        </p>
      )}
      {session.notice && <p role="alert">{session.notice}</p>}
      {blocked ? (
        <section className="checkout-card">
          {scope === 'session-unavailable' ? (
            <Button onClick={session.retryAccount}>Retry account</Button>
          ) : (
            <p role="status">
              {scope === 'checking'
                ? 'Checking your account…'
                : 'Use a customer account to check out.'}
            </p>
          )}
        </section>
      ) : basket.isLoading || options.isLoading ? (
        <p role="status">Loading checkout…</p>
      ) : basket.isError || options.isError ? (
        <section className="checkout-card" role="alert">
          <p>Checkout could not be loaded.</p>
          <Button
            onClick={() => {
              void basket.refetch();
              void options.refetch();
            }}
          >
            Retry checkout
          </Button>
        </section>
      ) : quote.data ? (
        <div className="checkout-layout">
          <section className="checkout-card">
            <p className="checkout-eyebrow">Review before payment</p>
            <h2>Check your order</h2>
            <h3>{quote.data.fulfilment.name}</h3>
            <p>{quote.data.fulfilment.estimate}</p>
            {typeof quote.data.fulfilment.address === 'object' &&
            quote.data.fulfilment.address ? (
              <p>
                {quote.data.fulfilment.address.recipient}
                <br />
                {quote.data.fulfilment.address.phone}
                <br />
                {quote.data.fulfilment.address.line1}{' '}
                {quote.data.fulfilment.address.line2}
                <br />
                {quote.data.fulfilment.address.city},{' '}
                {quote.data.fulfilment.address.state}, NG
              </p>
            ) : (
              <p>{quote.data.fulfilment.address}</p>
            )}
            <p>
              Quote valid until{' '}
              {new Date(quote.data.expiresAt).toLocaleString()}. Stock and
              prices are checked again when you place the order.
            </p>
            <div className="checkout-note">
              Online payment only. Placing your order reserves stock for 15
              minutes. Payment is confirmed by the server.
            </div>
            {message && <p role="alert">{message}</p>}
            <div className="checkout-actions">
              {!uncertainOrder && !recoveredOrder && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    quote.reset();
                    setOrderIntent(undefined);
                    setOrderRejected(false);
                    setMessage('');
                  }}
                >
                  Change details
                </Button>
              )}
              {!orderRejected && (
                <Button disabled={busy} onClick={() => void placeOrder()}>
                  {busy
                    ? 'Placing order…'
                    : uncertainOrder
                      ? 'Recover order with same request'
                      : `Place order · ${displayPrice(quote.data.totalMinor)}`}
                </Button>
              )}
            </div>
            {orderRejected && <Link to="/basket">Return to basket</Link>}
            {uncertainOrder && (
              <p>
                Do not start another order. Recover this exact attempt to avoid
                duplicate reservations. Keep this checkout page open until
                recovery finishes.
              </p>
            )}
          </section>
          <CheckoutSummary quote={quote.data} />
        </div>
      ) : !basket.data?.canQuote ? (
        <section className="checkout-card">
          <h2>Review your basket first</h2>
          <p>
            Your basket must contain available items with accepted current
            prices.
          </p>
          <Link to="/basket">Return to basket</Link>
        </section>
      ) : (
        <div className="checkout-layout">
          <section className="checkout-card">
            <p className="checkout-eyebrow">Details & delivery</p>
            <h2>Where should your order go?</h2>
            <div className="field">
              <label htmlFor="delivery-option">Delivery or pickup</label>
              <select
                id="delivery-option"
                value={optionId}
                disabled={busy || uncertainQuote}
                onChange={(event) => {
                  setOptionId(event.target.value);
                  setMessage('');
                }}
              >
                <option value="">Choose an available option</option>
                {options.data?.options
                  .filter((item) => item.active && item.feeMinor !== null)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {displayPrice(item.feeMinor ?? 0)}
                    </option>
                  ))}
              </select>
            </div>
            {!options.data?.options.length && (
              <p role="status">No delivery or pickup options are available.</p>
            )}
            {option && (
              <>
                <p>{option.estimate}</p>
                {option.kind === 'pickup' ? (
                  <>
                    <p>Pickup: {option.address}</p>
                    <Button
                      disabled={busy || uncertainQuote}
                      onClick={() => void requestQuote()}
                    >
                      Review quote
                    </Button>
                  </>
                ) : (
                  <AddressForm
                    key={option.id}
                    scope={scope}
                    option={option}
                    busy={busy || uncertainQuote}
                    submit={(address) => void requestQuote(address)}
                  />
                )}
              </>
            )}
            {message && <p role="alert">{message}</p>}
            {uncertainQuote && quoteIntent && (
              <Button
                disabled={busy}
                onClick={() => void requestQuote(undefined, quoteIntent)}
              >
                Retry same quote request
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy || uncertainQuote}
              onClick={() => void options.refetch()}
            >
              Refresh delivery options
            </Button>
          </section>
          <aside className="checkout-card checkout-summary">
            <h2>Your basket</h2>
            <ul>
              {basket.data.items.map((item) => (
                <li key={item.productId}>
                  <span>
                    {item.name}
                    <small>Quantity {item.quantity}</small>
                  </span>
                </li>
              ))}
            </ul>
            <p>
              Item subtotal {displayPrice(basket.data.itemsSubtotalMinor ?? 0)}
            </p>
            <p>
              The quote will include the server’s delivery fee and final total.
            </p>
            <Link to="/basket">Edit basket</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
