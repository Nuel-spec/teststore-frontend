import { http, HttpResponse } from 'msw';
import type { CheckoutFixture } from './checkout-fixtures';
export function checkoutHandlers(fixture: CheckoutFixture) {
  return [
    http.all(
      /\/api\/v1\/(checkout|orders|payments|baskets|me\/addresses)(?:\/|$)/,
      async ({ request }) => {
        const body: unknown =
          request.method === 'GET' ? undefined : await request.json();
        const reply = fixture.handle(
          request.method,
          new URL(request.url).pathname,
          request.headers,
          body,
        );
        return HttpResponse.json(reply.json, { status: reply.status });
      },
    ),
  ];
}
