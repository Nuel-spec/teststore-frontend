import { z } from 'zod';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
const codeSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }),
});
const messages: Record<string, string> = {
  QUOTE_STALE:
    'Prices, availability or delivery settings changed. Return to your basket and request a new quote.',
  QUOTE_EXPIRED:
    'This quote expired. Request a new quote before placing an order.',
  QUOTE_ALREADY_ORDERED:
    'This quote already has an order. Recover the original order instead of placing another.',
  STALE_BASKET_VERSION:
    'Your basket changed. Review it before requesting a new quote.',
  PRICE_CHANGED:
    'A price changed. Review and accept the current price in your basket.',
  PRODUCT_UNAVAILABLE:
    'An item is no longer available in this quantity. Review your basket.',
  CATALOGUE_CHANGED:
    'The catalogue changed. Review your basket and request a new quote.',
  UNSUPPORTED_ADDRESS:
    'Delivery is available only to the selected city in Lagos, Nigeria.',
  DELIVERY_OPTION_UNAVAILABLE:
    'This delivery option is no longer available. Refresh the delivery options.',
  CHECKOUT_NOT_CONFIGURED:
    'Checkout is not configured. Please try again later.',
  PAYMENTS_NOT_CONFIGURED:
    'Payments are not configured. Your order is not paid.',
  PAYMENT_PROVIDER_UNCERTAIN:
    'Payment could not be confirmed. Check status again; do not pay again.',
  PAYMENT_PROVIDER_CHANGED:
    'The payment provider changed. Contact support with your order ID.',
  ORDER_NOT_PAYABLE:
    'This order can no longer accept payment. Refresh its status.',
  IDEMPOTENCY_CONFLICT:
    'This request conflicts with an earlier attempt. Recover the original order or contact support.',
  STALE_ORDER_VERSION:
    'Your order changed. Refresh its status before cancelling.',
  INVALID_ORDER_TRANSITION:
    'This order cannot be cancelled. Refresh its status.',
  PAYMENT_EMAIL_REQUIRED:
    'Enter a valid email address for your payment receipt.',
  RECEIPT_NOT_READY:
    'Your receipt is available only after payment is confirmed.',
  UNAUTHENTICATED:
    'Access could not be verified. Sign in again. Guest access ends when this page session ends.',
  FORBIDDEN: 'Use the customer account that owns this checkout.',
  NOT_FOUND:
    'This checkout could not be found for the current account or guest session.',
  RATE_LIMITED:
    'Too many attempts. Please wait 15 minutes before trying again.',
  INVALID_INPUT: 'Check the entered details before trying again.',
};
export function checkoutError(error: unknown) {
  const code = codeSchema.safeParse(error);
  return (
    (code.success && messages[code.data.data.error.code]) ||
    'The result could not be confirmed. Retry the same attempt or check the order status.'
  );
}
/** Never let malformed order creation/parsing errors expose a tracking secret. */
export function safeCheckoutError(
  error: FetchBaseQueryError,
): FetchBaseQueryError {
  const parsed = codeSchema.safeParse(error);
  return typeof error.status === 'number'
    ? {
        status: error.status,
        data: {
          error: {
            code:
              parsed.success && messages[parsed.data.data.error.code]
                ? parsed.data.data.error.code
                : 'REQUEST_FAILED',
          },
        },
      }
    : {
        status: 'CUSTOM_ERROR',
        error: 'Checkout result could not be confirmed.',
      };
}
