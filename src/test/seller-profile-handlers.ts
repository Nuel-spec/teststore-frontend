import { http, HttpResponse } from 'msw';
import type { SellerProfileFixture } from './seller-profile-fixtures';
export function sellerProfileHandlers(fixture: SellerProfileFixture) {
  return [
    http.all(/\/api\/v1\/sellers(?:\/|$)/, async ({ request }) => {
      const body: unknown =
        request.method === 'GET' ? undefined : await request.json();
      const reply = fixture.handle(
        request.method,
        new URL(request.url).pathname,
        request.headers,
        body,
      );
      return HttpResponse.json(reply.json, { status: reply.status });
    }),
  ];
}
