import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { mockTokens, mockUser } from './auth-fixtures';
import { mockCategories, mockProduct } from './catalogue-fixtures';
import { emptyStatement } from './seller-finance-fixtures';

export const server = setupServer(
  ...['/banners', '/admin/banners', '/admin/reviews', '/support/threads'].map(
    (path) =>
      http.get('*/api/v1' + path, () =>
        HttpResponse.json({ data: { items: [], nextCursor: null } }),
      ),
  ),
  http.get('*/api/v1/admin/products', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/admin/payouts', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/admin/returns', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/admin/sellers', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/seller/earnings', () =>
    HttpResponse.json({ data: emptyStatement }),
  ),
  http.get('*/api/v1/seller/payouts', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/seller/bank', () =>
    HttpResponse.json({ data: { items: [] } }),
  ),
  http.get('*/api/v1/seller/orders', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/seller/products', () =>
    HttpResponse.json({ data: { items: [], nextCursor: null } }),
  ),
  http.get('*/api/v1/categories', () =>
    HttpResponse.json({ data: mockCategories }),
  ),
  http.get('*/api/v1/products', ({ request }) => {
    const q = new URL(request.url).searchParams;
    return HttpResponse.json({
      data: {
        items: [],
        page: Number(q.get('page') ?? 1),
        limit: Number(q.get('limit') ?? 12),
        hasMore: false,
      },
    });
  }),
  http.get('*/api/v1/products/:id', () =>
    HttpResponse.json({ data: { ...mockProduct, images: [] } }),
  ),
  http.get('*/api/v1/sellers/me/capabilities', () =>
    HttpResponse.json({
      data: {
        sellerId: '77777777-7777-4777-8777-777777777777',
        status: 'approved',
        canSell: true,
        identityStatus: 'not_started',
        identityVerified: false,
        verificationEnabled: false,
      },
    }),
  ),
  http.post('*/api/v1/auth/login', async ({ request }) => {
    const body: unknown = await request.json();
    const email =
      typeof body === 'object' &&
      body !== null &&
      'email' in body &&
      typeof body.email === 'string'
        ? body.email
        : '';
    return HttpResponse.json(
      mockTokens(
        email.startsWith('admin')
          ? 'administrator'
          : email.startsWith('seller')
            ? 'seller'
            : 'customer',
      ),
    );
  }),
  http.get('*/api/v1/me', ({ request }) => {
    const token = request.headers.get('authorization');
    if (!token)
      return HttpResponse.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Unauthorized' } },
        { status: 401 },
      );
    return HttpResponse.json(
      mockUser(
        token.startsWith('Bearer a')
          ? 'administrator'
          : token.startsWith('Bearer f')
            ? 'finance'
            : token.startsWith('Bearer s')
              ? 'seller'
              : 'customer',
      ),
    );
  }),
  http.post('*/api/v1/auth/refresh', () => HttpResponse.json(mockTokens())),
  http.post(
    '*/api/v1/auth/logout',
    () => new HttpResponse(null, { status: 204 }),
  ),
  http.post('*/api/v1/auth/register', () =>
    HttpResponse.json(mockUser(), { status: 201 }),
  ),
  http.post('*/api/v1/auth/password/forgot', () =>
    HttpResponse.json({ data: { status: 'accepted' } }, { status: 202 }),
  ),
  http.post('*/api/v1/auth/verification/request', () =>
    HttpResponse.json({ data: { status: 'accepted' } }, { status: 202 }),
  ),
  http.post(
    '*/api/v1/auth/verify-email',
    () => new HttpResponse(null, { status: 204 }),
  ),
  http.post(
    '*/api/v1/auth/password/reset',
    () => new HttpResponse(null, { status: 204 }),
  ),
);
