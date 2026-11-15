import { transitionSchema } from '../features/seller-orders/contracts';
import type { Portion } from '../features/seller-orders/contracts';
export const sellerOrder: Portion = {
  suborderId: '88888888-8888-4888-8888-888888888888',
  orderId: '99999999-9999-4999-8999-999999999999',
  status: 'paid',
  version: 1,
  snapshot: {
    id: '88888888-8888-4888-8888-888888888888',
    sellerId: '77777777-7777-4777-8777-777777777777',
    itemsSubtotalMinor: 5000000,
    items: [
      {
        productId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        sellerId: '77777777-7777-4777-8777-777777777777',
        name: 'Synthetic ceramic mug',
        quantity: 2,
        unitPriceMinor: 2500000,
        lineTotalMinor: 5000000,
      },
    ],
  },
};
export class SellerOrdersFixture {
  portions: Portion[] = [structuredClone(sellerOrder)];
  approved = true;
  readError: string | null = null;
  actionError: string | null = null;
  loseNext = false;
  invalidReceipt = false;
  requests: { method: string; url: string; body: unknown; headers: Headers }[] =
    [];
  handle(method: string, url: string, headers: Headers, body: unknown) {
    this.requests.push({ method, url, headers, body });
    const fail = (code: string, status = 409) => ({
      status,
      json: { error: { code } },
    });
    if (!this.approved) return fail('SELLER_NOT_APPROVED', 403);
    const path = new URL(url).pathname;
    if (method === 'GET' && path === '/api/v1/seller/orders') {
      if (this.readError) return fail(this.readError, 503);
      const after = new URL(url).searchParams.get('after') ?? '';
      const items = this.portions
        .filter((item) => item.suborderId > after)
        .sort((a, b) => a.suborderId.localeCompare(b.suborderId));
      return {
        status: 200,
        json: {
          data: {
            items: items
              .slice(0, 50)
              .map((item) => ({ ...item, version: String(item.version) })),
            nextCursor: items.length > 50 ? items[49]!.suborderId : null,
          },
        },
      };
    }
    const id = path.split('/')[5];
    const item = this.portions.find((portion) => portion.suborderId === id);
    if (method !== 'PATCH' || !path.endsWith('/status') || !item)
      return fail('NOT_FOUND', 404);
    if (this.actionError)
      return fail(
        this.actionError,
        this.actionError === 'RATE_LIMITED' ? 429 : 409,
      );
    const input = transitionSchema.safeParse(body);
    if (!input.success) return fail('INVALID_INPUT', 400);
    if (input.data.expectedVersion !== item.version)
      return fail('STALE_FULFILMENT_VERSION');
    if (!(
      (item.status === 'paid' && input.data.status === 'processing') ||
      (item.status === 'processing' &&
        input.data.status === 'ready_for_handoff')
    ))
      return fail('INVALID_FULFILMENT_TRANSITION');
    item.status = input.data.status;
    item.version++;
    if (this.loseNext) {
      this.loseNext = false;
      return fail('INTERNAL_ERROR', 503);
    }
    return {
      status: 200,
      json: {
        data: {
          suborderId: this.invalidReceipt
            ? sellerOrder.orderId
            : item.suborderId,
          status: item.status,
          version: item.version,
        },
      },
    };
  }
}
