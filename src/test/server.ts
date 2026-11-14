import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { mockTokens, mockUser } from './auth-fixtures';

export const server = setupServer(
  http.get('*/api/v1/sellers/me/capabilities', () =>
    HttpResponse.json({
      data: {
        sellerId: 'synthetic-seller',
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
