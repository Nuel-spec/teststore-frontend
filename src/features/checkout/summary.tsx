import { displayPrice } from '../catalogue/contracts';
import type { Quote } from './contracts';

export function CheckoutSummary({ quote }: { quote: Quote }) {
  return (
    <aside
      className="checkout-card checkout-summary"
      aria-label="Order summary"
    >
      <h2>Your order</h2>
      <ul>
        {quote.items.map((item) => (
          <li key={item.productId}>
            <span>
              {item.name}
              <small>Quantity {item.quantity}</small>
            </span>
            <strong>{displayPrice(item.lineTotalMinor)}</strong>
          </li>
        ))}
      </ul>
      <dl>
        <dt>Subtotal</dt>
        <dd>{displayPrice(quote.itemsSubtotalMinor)}</dd>
        <dt>Delivery</dt>
        <dd>{displayPrice(quote.deliveryFeeMinor)}</dd>
        <dt>Total</dt>
        <dd>
          <strong>{displayPrice(quote.totalMinor)}</strong>
        </dd>
      </dl>
      <p>All prices and payment in NGN.</p>
      {quote.indicativeUsd && (
        <p>
          Indicative USD {(quote.indicativeUsd.totalMinor / 100).toFixed(2)}{' '}
          only. Rate recorded{' '}
          {new Date(quote.indicativeUsd.rateUpdatedAt).toLocaleString()}.
        </p>
      )}
    </aside>
  );
}
