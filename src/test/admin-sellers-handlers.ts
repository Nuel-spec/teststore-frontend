import { http, HttpResponse } from 'msw';
import type { AdminSellersFixture } from './admin-sellers-fixtures';
export function adminSellersHandlers(fixture: AdminSellersFixture) {
  return [
    http.all(/\/api\/v1\/admin\/sellers(?:\/|\?|$)/, async ({ request }) => {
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
