import { http, HttpResponse } from 'msw';
import type { SellerOrdersFixture } from './seller-orders-fixtures';
export function sellerOrdersHandlers(fixture: SellerOrdersFixture) {
  return [
    http.all(/\/api\/v1\/seller\/orders(?:\/|\?|$)/, async ({ request }) => {
      const body: unknown =
        request.method === 'GET' ? undefined : await request.json();
      const result = fixture.handle(
        request.method,
        request.url,
        request.headers,
        body,
      );
      return HttpResponse.json(result.json, { status: result.status });
    }),
  ];
}
