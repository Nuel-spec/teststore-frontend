import { http, HttpResponse } from 'msw';
import type { CustomerServiceFixture } from './customer-service-fixtures';
export function customerServiceHandlers(fixture: CustomerServiceFixture) {
  return [
    http.all(/\/api\/v1\/(orders|support)(?:\/|$)/, async ({ request }) => {
      const body: unknown =
        request.method === 'GET' ? undefined : await request.json();
      const reply = fixture.handle(
        request.method,
        request.url,
        request.headers,
        body,
      );
      return HttpResponse.json(reply.json, { status: reply.status });
    }),
  ];
}
