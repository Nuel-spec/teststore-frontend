import { http, HttpResponse } from 'msw';
import type { AdminOperationsFixture } from './admin-operations-fixtures';
export function adminOperationsHandlers(fixture: AdminOperationsFixture) {
  return [
    http.all(
      /\/api\/v1\/admin\/(orders|fulfilment|returns)(?:\/|\?|$)/,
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
