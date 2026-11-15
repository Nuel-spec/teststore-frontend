import { http, HttpResponse } from 'msw';
import type { StaffBusinessFixture } from './staff-business-fixtures';
import { imageBase64 } from './seller-catalogue-fixtures';
export function staffBusinessHandlers(fixture: StaffBusinessFixture) {
  return [
    http.get('*/api/v1/categories', () =>
      HttpResponse.json({ data: fixture.categories.filter((c) => c.active) }),
    ),
    http.get(
      /\/api\/v1\/admin\/products\/[^/]+\/images\/[^/]+$/,
      () =>
        new HttpResponse(
          Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0)),
          { headers: { 'Content-Type': 'image/webp' } },
        ),
    ),
    http.all(
      /\/api\/v1\/(admin\/(products|categories|earnings|commission|payouts|reports)|finance\/)(?:.*)/,
      async ({ request }) => {
        const body: unknown =
          request.method === 'GET'
            ? undefined
            : request.headers
                  .get('Content-Type')
                  ?.startsWith('application/json')
              ? await request.json()
              : await request.arrayBuffer();
        const r = fixture.handle(
          request.method,
          request.url,
          request.headers,
          body,
        );
        return r.text !== undefined
          ? new HttpResponse(r.text, {
              status: r.status,
              headers: { 'Content-Type': 'text/csv' },
            })
          : r.status === 204
            ? new HttpResponse(null, { status: 204 })
            : new HttpResponse(JSON.stringify(r.json), {
                status: r.status,
                headers: { 'Content-Type': 'application/json' },
              });
      },
    ),
  ];
}
