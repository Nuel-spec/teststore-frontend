import { z } from 'zod';
import type { Basket } from '../features/basket/contracts';
import { mockProduct } from './catalogue-fixtures';

export const guestBasketId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
export const customerBasketId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
export const guestToken = 'g'.repeat(43);
// Generated 2×2 WebP, no real product photography or account data.
export const mockWebP =
  'UklGRiwAAABXRUJQVlA4ICAAAABwAQCdASoCAAIAAUAmJYwCdAF1AAD++qKQYUl0uLQAAA==';
const setBody = z
  .object({
    basketId: z.uuid(),
    productId: z.uuid(),
    quantity: z.number().int().min(1).max(99),
    expectedVersion: z.number().int(),
    expectedPriceMinor: z.number().int(),
  })
  .strict();
const removeBody = z.object({ expectedVersion: z.number().int() }).strict();
const mergeBody = z
  .object({
    basketId: z.uuid(),
    guestBasketId: z.uuid(),
    guestToken: z.string(),
    expectedVersion: z.number().int(),
    expectedGuestVersion: z.number().int(),
  })
  .strict();
type Reply = {
  status: number;
  json: { data?: unknown; error?: { code: string } };
};
export function emptyBasket(ownerType: 'guest' | 'customer'): Basket {
  return {
    id: ownerType === 'guest' ? guestBasketId : customerBasketId,
    ownerType,
    version: 1,
    currency: 'NGN',
    items: [],
    itemsSubtotalMinor: 0,
    canQuote: false,
  };
}

/** Synthetic contract fixture shared by MSW and Playwright; never a live server. */
export class BasketFixture {
  guest = emptyBasket('guest');
  customer = emptyBasket('customer');
  creates = 0;
  consumed = false;
  requests: {
    method: string;
    path: string;
    guest: boolean;
    bearer: boolean;
    key: string | null;
    body: unknown;
  }[] = [];
  private receipts = new Map<string, { body: string; reply: Reply }>();
  private error(code: string, status = 409): Reply {
    return { status, json: { error: { code } } };
  }
  handle(method: string, path: string, headers: Headers, body: unknown): Reply {
    const bearer = Boolean(headers.get('authorization')),
      guest = headers.has('x-guest-token'),
      key = headers.get('idempotency-key');
    this.requests.push({ method, path, guest, bearer, key, body });
    if (guest && bearer) return this.error('AMBIGUOUS_CREDENTIALS', 400);
    if (path === '/api/v1/baskets' && method === 'POST') {
      if (!z.object({}).strict().safeParse(body).success || guest)
        return this.error('INVALID_INPUT', 400);
      this.creates++;
      const value = bearer ? this.customer : this.guest;
      return {
        status: bearer ? 200 : 201,
        json: {
          data: {
            id: value.id,
            ownerType: value.ownerType,
            version: value.version,
            currency: 'NGN',
            ...(!bearer ? { guestToken } : {}),
          },
        },
      };
    }
    if (!bearer && headers.get('x-guest-token') !== guestToken)
      return this.error('UNAUTHENTICATED', 401);
    const basket = bearer ? this.customer : this.guest;
    if (method === 'GET') {
      if (!path.endsWith(basket.id)) return this.error('NOT_FOUND', 404);
      if (guest && this.consumed) return this.error('BASKET_MERGED', 410);
      return { status: 200, json: { data: structuredClone(basket) } };
    }
    if (!key) return this.error('INVALID_INPUT', 400);
    const fingerprint = JSON.stringify({ method, path, body });
    const receipt = this.receipts.get(key);
    if (receipt)
      return receipt.body === fingerprint
        ? receipt.reply
        : this.error('IDEMPOTENCY_CONFLICT');
    if (guest && this.consumed) return this.error('BASKET_MERGED', 410);
    if (path.endsWith('/merge')) {
      const parsed = mergeBody.safeParse(body);
      if (!bearer || !parsed.success) return this.error('INVALID_INPUT', 400);
      if (
        parsed.data.guestToken !== guestToken ||
        parsed.data.guestBasketId !== this.guest.id ||
        parsed.data.basketId !== this.customer.id
      )
        return this.error('NOT_FOUND', 404);
      if (
        parsed.data.expectedVersion !== this.customer.version ||
        parsed.data.expectedGuestVersion !== this.guest.version
      )
        return this.error('STALE_BASKET_VERSION');
      for (const item of this.guest.items) {
        const target = this.customer.items.find(
          (value) => value.productId === item.productId,
        );
        if (target) target.quantity += item.quantity;
        else this.customer.items.push(structuredClone(item));
      }
      this.guest.items = [];
      this.guest.version++;
      this.customer.version++;
      this.consumed = true;
    } else if (method === 'POST' && path.endsWith('/items')) {
      const parsed = setBody.safeParse(body);
      if (!parsed.success) return this.error('INVALID_INPUT', 400);
      if (parsed.data.basketId !== basket.id)
        return this.error('NOT_FOUND', 404);
      if (parsed.data.expectedVersion !== basket.version)
        return this.error('STALE_BASKET_VERSION');
      basket.items = [
        {
          productId: parsed.data.productId,
          quantity: parsed.data.quantity,
          name: mockProduct.name,
          acknowledgedPriceMinor: parsed.data.expectedPriceMinor,
          currentPriceMinor: parsed.data.expectedPriceMinor,
          available: true,
          priceChanged: false,
        },
      ];
      basket.version++;
    } else if (method === 'DELETE') {
      const parsed = removeBody.safeParse(body);
      if (!parsed.success) return this.error('INVALID_INPUT', 400);
      if (parsed.data.expectedVersion !== basket.version)
        return this.error('STALE_BASKET_VERSION');
      basket.items = basket.items.filter(
        (item) => !path.endsWith(item.productId),
      );
      basket.version++;
    } else return this.error('NOT_FOUND', 404);
    basket.itemsSubtotalMinor = basket.items.reduce(
      (sum, item) => sum + item.quantity * (item.currentPriceMinor ?? 0),
      0,
    );
    basket.canQuote = basket.items.length > 0;
    const reply: Reply = {
      status: 200,
      json: {
        data: {
          id: basket.id,
          ownerType: basket.ownerType,
          version: basket.version,
          currency: 'NGN',
        },
      },
    };
    this.receipts.set(key, { body: fingerprint, reply });
    return reply;
  }
}
