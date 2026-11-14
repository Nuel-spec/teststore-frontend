import { z } from 'zod';
import { addressSchema } from '../features/checkout/contracts';
import type { Order, Payment, Quote } from '../features/checkout/contracts';
import {
  BasketFixture,
  guestBasketId,
  customerBasketId,
  guestToken,
} from './basket-fixtures';
import { mockProduct } from './catalogue-fixtures';

export const optionId = '12121212-1212-4212-8212-121212121212';
export const quoteId = '22222222-2222-4222-8222-222222222222';
export const orderId = '33333333-3333-4333-8333-333333333333';
export const paymentId = '44444444-4444-4444-8444-444444444444';
export const orderToken = 'o'.repeat(43);
export const testAddress = {
  recipient: 'Synthetic Buyer',
  phone: '+2348000000000',
  line1: '1 Synthetic Street',
  line2: '',
  city: 'Ikeja',
  state: 'Lagos',
  country: 'NG',
} as const;
export const checkoutOptions = {
  options: [
    {
      id: optionId,
      code: 'ikeja',
      kind: 'delivery',
      name: 'Synthetic Ikeja delivery',
      city: 'Ikeja',
      address: null,
      feeMinor: 500000,
      estimate: 'Synthetic delivery estimate',
      active: true,
      version: 1,
    },
  ],
  settings: {
    ngnMinorPerUsd: null,
    version: 1,
    updatedAt: '2026-11-14T10:00:00.000000Z',
  },
  currency: 'NGN',
  quoteLifetimeSeconds: 900,
  deliveryFeeBasis: 'once_per_basket',
  allocationPolicy: 'item_subtotal_largest_remainder',
};
export function makeQuote(guest = true): Quote {
  return {
    id: quoteId,
    basketId: guest ? guestBasketId : customerBasketId,
    basketVersion: 1,
    currency: 'NGN',
    items: [
      {
        productId: mockProduct.id,
        name: mockProduct.name,
        sellerId: null,
        quantity: 1,
        unitPriceMinor: mockProduct.priceMinor,
        lineTotalMinor: mockProduct.priceMinor,
        productVersion: 1,
      },
    ],
    itemsSubtotalMinor: mockProduct.priceMinor,
    deliveryFeeMinor: 500000,
    totalMinor: mockProduct.priceMinor + 500000,
    fulfilment: {
      optionId,
      kind: 'delivery',
      name: 'Synthetic Ikeja delivery',
      city: 'Ikeja',
      estimate: 'Synthetic delivery estimate',
      address: testAddress,
    },
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  };
}
export function makeOrder(guest = true): Order {
  const quote = makeQuote(guest);
  return {
    id: orderId,
    basketId: quote.basketId,
    quoteId,
    currency: 'NGN',
    paymentMethod: 'online',
    status: 'pending_payment',
    version: 1,
    createdAt: quote.createdAt,
    expiresAt: quote.expiresAt,
    itemsSubtotalMinor: quote.itemsSubtotalMinor,
    deliveryFeeMinor: quote.deliveryFeeMinor,
    totalMinor: quote.totalMinor,
    fulfilment: quote.fulfilment,
    quoteSnapshot: quote,
  };
}
const quoteBody = z
  .object({
    basketId: z.uuid(),
    expectedVersion: z.number().int(),
    optionId: z.uuid(),
    address: addressSchema.optional(),
  })
  .strict();
const orderBody = z
  .object({
    basketId: z.uuid(),
    quoteId: z.uuid(),
    paymentMethod: z.literal('online'),
  })
  .strict();
const initializeBody = z
  .object({ orderId: z.uuid(), email: z.email().optional() })
  .strict();
const verifyBody = z
  .object({ orderId: z.uuid(), reference: z.string() })
  .strict();

/** Synthetic stateful server for frontend tests; no production API or payment calls. */
export class CheckoutFixture {
  basket = new BasketFixture();
  order: Order = makeOrder();
  payment: Payment = {
    id: paymentId,
    orderId,
    reference: 'LH-synthetic-reference',
    provider: 'fake',
    status: 'pending',
    authorizationUrl: 'https://example.invalid/synthetic',
    reviewReason: null,
    currency: 'NGN',
    amountMinor: makeQuote().totalMinor,
  };
  quoteError = '';
  verifyState: 'paid' | 'pending' | 'review' = 'paid';
  requests: {
    method: string;
    path: string;
    headers: Headers;
    body: unknown;
  }[] = [];
  private receipts = new Map<string, { fingerprint: string; data: unknown }>();
  constructor() {
    for (const basket of [this.basket.guest, this.basket.customer]) {
      basket.items = [
        {
          productId: mockProduct.id,
          name: mockProduct.name,
          quantity: 1,
          acknowledgedPriceMinor: mockProduct.priceMinor,
          currentPriceMinor: mockProduct.priceMinor,
          available: true,
          priceChanged: false,
        },
      ];
      basket.itemsSubtotalMinor = mockProduct.priceMinor;
      basket.canQuote = true;
    }
  }
  handle(
    method: string,
    path: string,
    headers: Headers,
    body: unknown,
  ): { status: number; json: { data?: unknown; error?: { code: string } } } {
    this.requests.push({ method, path, headers, body });
    const ok = (data: unknown, status = 200) => ({ status, json: { data } });
    const fail = (code: string, status = 409) => ({
      status,
      json: { error: { code } },
    });
    if (path.includes('/baskets'))
      return this.basket.handle(method, path, headers, body);
    if (path === '/api/v1/checkout/options') return ok(checkoutOptions);
    const bearer = headers.has('authorization'),
      guest = headers.has('x-guest-token'),
      tracking = headers.has('x-order-token');
    if ([bearer, guest, tracking].filter(Boolean).length !== 1)
      return fail('AMBIGUOUS_CREDENTIALS', 400);
    const basketAction =
      path === '/api/v1/checkout/quotes' || path === '/api/v1/orders';
    if (
      !bearer &&
      (basketAction
        ? headers.get('x-guest-token') !== guestToken
        : headers.get('x-order-token') !== orderToken)
    )
      return fail('UNAUTHENTICATED', 401);
    if (path === '/api/v1/me/addresses') {
      if (!bearer) return fail('FORBIDDEN', 403);
      if (method === 'GET') return ok([{ id: optionId, ...testAddress }]);
      const address = addressSchema.safeParse(body);
      return address.success
        ? ok({ id: optionId, ...address.data }, 201)
        : fail('INVALID_INPUT', 400);
    }
    if (method === 'GET' && path === `/api/v1/orders/${orderId}`)
      return ok(structuredClone(this.order));
    if (method === 'GET' && path.endsWith('/receipt'))
      return this.order.status === 'paid'
        ? ok({
            id: paymentId,
            orderId,
            reference: this.payment.reference,
            provider: this.payment.provider,
            currency: 'NGN',
            totalMinor: this.order.totalMinor,
            itemsSubtotalMinor: this.order.itemsSubtotalMinor,
            deliveryFeeMinor: this.order.deliveryFeeMinor,
            suborders: [],
            paidAt: new Date().toISOString(),
          })
        : fail('RECEIPT_NOT_READY');
    if (method === 'PATCH') {
      const parsed = z
        .object({
          status: z.literal('cancelled'),
          expectedVersion: z.number(),
          reasonCode: z.literal('customer_request'),
        })
        .strict()
        .safeParse(body);
      if (!parsed.success) return fail('INVALID_INPUT', 400);
      if (parsed.data.expectedVersion !== this.order.version)
        return fail('STALE_ORDER_VERSION');
      this.order = {
        ...this.order,
        status: 'cancelled',
        version: this.order.version + 1,
      };
      return ok(this.order);
    }
    if (path === '/api/v1/payments/verify') {
      const parsed = verifyBody.safeParse(body);
      if (
        !parsed.success ||
        parsed.data.orderId !== orderId ||
        parsed.data.reference !== this.payment.reference
      )
        return fail('NOT_FOUND', 404);
      this.payment = { ...this.payment, status: this.verifyState };
      if (this.verifyState === 'paid')
        this.order = {
          ...this.order,
          status: 'paid',
          version: this.order.version + 1,
        };
      return ok(this.payment);
    }
    const key = headers.get('idempotency-key');
    if (!key) return fail('INVALID_INPUT', 400);
    const fingerprint = JSON.stringify({ path, body }),
      prior = this.receipts.get(key);
    if (prior)
      return prior.fingerprint === fingerprint
        ? ok(prior.data, path === '/api/v1/payments/initialize' ? 200 : 201)
        : fail('IDEMPOTENCY_CONFLICT');
    let data: unknown;
    if (path === '/api/v1/checkout/quotes') {
      if (this.quoteError) return fail(this.quoteError);
      const parsed = quoteBody.safeParse(body);
      if (!parsed.success) return fail('INVALID_INPUT', 400);
      data = {
        ...makeQuote(!bearer),
        basketVersion: parsed.data.expectedVersion,
        fulfilment: {
          ...makeQuote().fulfilment,
          address: parsed.data.address ?? null,
        },
      };
    } else if (path === '/api/v1/orders') {
      if (!orderBody.safeParse(body).success) return fail('INVALID_INPUT', 400);
      this.order = makeOrder(!bearer);
      const basket = bearer ? this.basket.customer : this.basket.guest;
      basket.items = [];
      basket.canQuote = false;
      basket.itemsSubtotalMinor = 0;
      basket.version++;
      data = { ...this.order, ...(!bearer ? { orderToken } : {}) };
    } else if (path === '/api/v1/payments/initialize') {
      const parsed = initializeBody.safeParse(body);
      if (!parsed.success || (!bearer && !parsed.data.email))
        return fail('PAYMENT_EMAIL_REQUIRED', 400);
      data = this.payment;
    } else return fail('NOT_FOUND', 404);
    this.receipts.set(key, { fingerprint, data });
    return ok(data, path === '/api/v1/payments/initialize' ? 200 : 201);
  }
}
