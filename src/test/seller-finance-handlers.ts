import { http, HttpResponse } from 'msw';
import type { SellerFinanceFixture } from './seller-finance-fixtures';
export function sellerFinanceHandlers(fixture: SellerFinanceFixture) {
  return [
    http.all(
      /\/api\/v1\/seller\/(earnings|payouts|bank)(?:\/|\?|$)/,
      async ({ request }) => {
        const body: unknown =
          request.method === 'GET' ? undefined : await request.json();
        const result = fixture.handle(
          request.method,
          request.url,
          request.headers,
          body,
        );
        return HttpResponse.json(result.json, { status: result.status });
      },
    ),
  ];
}
