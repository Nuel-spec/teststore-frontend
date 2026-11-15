import { http, HttpResponse } from 'msw';
import type { M14Fixture } from './m14-fixtures';
export const m14Pattern =
  /\/api\/v1\/(support\/threads|admin\/(banners|reviews|marketing|notifications))(?:.*)/;
export function m14Handlers(f: M14Fixture) {
  return [
    http.all(m14Pattern, async ({ request }) => {
      const body: unknown =
        request.method === 'GET' ? undefined : await request.json();
      const r = f.handle(request.method, request.url, request.headers, body);
      return new HttpResponse(JSON.stringify(r.json), {
        status: r.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  ];
}
