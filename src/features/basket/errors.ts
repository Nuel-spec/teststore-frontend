import { z } from 'zod';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

const schema = z.object({
  status: z.union([z.string(), z.number()]),
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const messages: Record<string, string> = {
  PRICE_CHANGED:
    'The price changed. Review the current price before trying again.',
  PRODUCT_UNAVAILABLE:
    'This quantity is no longer available. Review the product or reduce the quantity.',
  CATALOGUE_CHANGED:
    'The catalogue changed. Refresh and review the item before trying again.',
  STALE_BASKET_VERSION:
    'Your basket changed elsewhere. Review the refreshed basket before trying again.',
  BASKET_LIMIT_EXCEEDED:
    'A basket supports up to 50 products and 99 units of each product.',
  BASKET_MERGED:
    'This guest basket has already been transferred to an account.',
  FORBIDDEN: 'Use a customer account to manage a basket.',
  UNAUTHENTICATED:
    'Your basket session could not be verified. Sign in again or start a new guest visit.',
  RATE_LIMITED:
    'Too many basket changes. Please wait 15 minutes before trying again.',
  IDEMPOTENCY_CONFLICT:
    'This change conflicts with a previous request. Refresh and review the basket.',
  ITEM_NOT_FOUND: 'This item has already been removed. Refresh the basket.',
};
export function basketError(error: unknown) {
  const parsed = schema.safeParse(error);
  const code = parsed.success ? parsed.data.data?.error.code : undefined;
  return code && messages[code]
    ? messages[code]
    : 'The change could not be confirmed. Check your connection and review the basket.';
}
export function uncertainChange(error: unknown) {
  const parsed = schema.safeParse(error);
  return (
    !parsed.success ||
    typeof parsed.data.status === 'string' ||
    parsed.data.status >= 500
  );
}

/** A malformed creation response may contain the one-time guest secret. */
export function sanitizedBasketError(
  error: FetchBaseQueryError,
): FetchBaseQueryError {
  const parsed = schema.safeParse(error);
  const code = parsed.success ? parsed.data.data?.error.code : undefined;
  if (typeof error.status === 'number')
    return {
      status: error.status,
      data: {
        error: { code: code && messages[code] ? code : 'REQUEST_FAILED' },
      },
    };
  return {
    status: 'CUSTOM_ERROR',
    error: 'Basket request could not be confirmed.',
  };
}
