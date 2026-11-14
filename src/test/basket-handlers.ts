import { http, HttpResponse } from 'msw';
import type { BasketFixture } from './basket-fixtures';

export function basketHandlers(fixture: BasketFixture) {
  async function respond(request: Request) {
    const body: unknown =
      request.method === 'GET' ? undefined : await request.json();
    const reply = fixture.handle(
      request.method,
      new URL(request.url).pathname,
      request.headers,
      body,
    );
    return HttpResponse.json(reply.json, { status: reply.status });
  }
  return [
    http.all('*/api/v1/baskets', ({ request }) => respond(request)),
    http.all('*/api/v1/baskets/*', ({ request }) => respond(request)),
  ];
}
