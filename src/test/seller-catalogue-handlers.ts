import { http, HttpResponse } from 'msw';
import { imageBase64 } from './seller-catalogue-fixtures';
import type { SellerCatalogueFixture } from './seller-catalogue-fixtures';

export function sellerCatalogueHandlers(fixture: SellerCatalogueFixture) {
  return [
    http.all(/\/api\/v1\/seller\/products(?:\/|\?|$)/, async ({ request }) => {
      if (
        request.method === 'GET' &&
        /\/images\//.test(new URL(request.url).pathname)
      ) {
        fixture.requests.push({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: undefined,
        });
        return new HttpResponse(
          Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0)),
          { headers: { 'Content-Type': 'image/webp' } },
        );
      }
      const body: unknown =
        request.method === 'GET'
          ? undefined
          : request.headers.get('content-type')?.startsWith('image/')
            ? await request.arrayBuffer()
            : await request.json();
      const reply = fixture.handle(
        request.method,
        request.url,
        request.headers,
        body,
      );
      return reply.status === 204
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json(reply.json, { status: reply.status });
    }),
  ];
}
