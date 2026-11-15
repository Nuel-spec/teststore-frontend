import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mockCategories, mockProduct } from '../src/test/catalogue-fixtures';
import { emptyStatement } from '../src/test/seller-finance-fixtures';

export const test = base.extend({
  page: async ({ page }, use) => {
    // Every API request is intercepted: browser tests never reach a real backend.
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/admin/returns')
        return route.fulfill({
          json: { data: { items: [], nextCursor: null } },
        });
      if (path === '/api/v1/admin/sellers')
        return route.fulfill({
          json: { data: { items: [], nextCursor: null } },
        });
      if (path === '/api/v1/seller/earnings')
        return route.fulfill({ json: { data: emptyStatement } });
      if (path === '/api/v1/seller/payouts')
        return route.fulfill({
          json: { data: { items: [], nextCursor: null } },
        });
      if (path === '/api/v1/seller/bank')
        return route.fulfill({ json: { data: { items: [] } } });
      if (path === '/api/v1/categories')
        return route.fulfill({ json: { data: mockCategories } });
      if (path === '/api/v1/products') {
        const q = new URL(route.request().url()).searchParams;
        return route.fulfill({
          json: {
            data: {
              items: [],
              page: Number(q.get('page') ?? 1),
              limit: Number(q.get('limit') ?? 12),
              hasMore: false,
            },
          },
        });
      }
      if (/^\/api\/v1\/products\/[^/]+$/.test(path))
        return route.fulfill({
          json: { data: { ...mockProduct, images: [] } },
        });
      if (
        [
          '/api/v1/seller/products',
          '/api/v1/seller/orders',
          '/api/v1/admin/products',
          '/api/v1/banners',
          '/api/v1/admin/banners',
          '/api/v1/admin/reviews',
          '/api/v1/support/threads',
          '/api/v1/admin/payouts',
        ].includes(path) &&
        route.request().method() === 'GET'
      )
        return route.fulfill({
          json: { data: { items: [], nextCursor: null } },
        });
      const body: unknown = route.request().postDataJSON();
      const email =
        typeof body === 'object' &&
        body !== null &&
        'email' in body &&
        typeof body.email === 'string'
          ? body.email
          : '';
      if (path === '/api/v1/auth/login') {
        const prefix = email.startsWith('admin')
          ? 'a'
          : email.startsWith('support')
            ? 'u'
            : email.startsWith('finance')
              ? 'f'
              : email.startsWith('seller')
                ? 's'
                : 'c';
        return route.fulfill({
          json: {
            data: {
              accessToken: prefix.repeat(43),
              refreshToken: 'r'.repeat(43),
              tokenType: 'Bearer',
              expiresIn: 900,
            },
          },
        });
      }
      if (path === '/api/v1/me') {
        const auth = route.request().headers().authorization;
        if (!auth)
          return route.fulfill({
            status: 401,
            json: { error: { code: 'UNAUTHENTICATED' } },
          });
        return route.fulfill({
          json: {
            data: {
              id: auth.startsWith('Bearer f')
                ? '22222222-2222-4222-8222-222222222222'
                : '11111111-1111-4111-8111-111111111111',
              email: 'person@example.test',
              name: 'Test Customer',
              verified: true,
              role: auth.startsWith('Bearer a')
                ? 'administrator'
                : auth.startsWith('Bearer u')
                  ? 'support'
                  : auth.startsWith('Bearer f')
                    ? 'finance'
                    : 'customer',
            },
          },
        });
      }
      if (path === '/api/v1/sellers/me/capabilities') {
        if (route.request().headers().authorization?.startsWith('Bearer s'))
          return route.fulfill({
            json: {
              data: {
                sellerId: '77777777-7777-4777-8777-777777777777',
                status: 'approved',
                canSell: true,
              },
            },
          });
        return route.fulfill({
          status: 404,
          json: { error: { code: 'NOT_FOUND' } },
        });
      }
      if (path === '/api/v1/sellers/me') {
        return route.fulfill({
          json: {
            data: {
              id: '77777777-7777-4777-8777-777777777777',
              userId: '11111111-1111-4111-8111-111111111111',
              sellerType: 'individual',
              displayName: 'Synthetic Store',
              businessName: null,
              phone: '+2348000000000',
              status: 'approved',
              identityStatus: 'not_started',
              version: 1,
            },
          },
        });
      }
      if (
        [
          '/api/v1/auth/logout',
          '/api/v1/auth/verify-email',
          '/api/v1/auth/password/reset',
        ].includes(path)
      )
        return route.fulfill({ status: 204 });
      if (path === '/api/v1/auth/register')
        return route.fulfill({
          status: 201,
          json: {
            data: {
              id: 'synthetic-user',
              email: 'person@example.test',
              name: 'Customer',
              role: 'customer',
              verified: false,
            },
          },
        });
      if (
        [
          '/api/v1/auth/password/forgot',
          '/api/v1/auth/verification/request',
        ].includes(path)
      )
        return route.fulfill({
          status: 202,
          json: { data: { status: 'accepted' } },
        });
      return route.fulfill({
        status: 501,
        json: { error: { code: 'UNMOCKED_TEST_REQUEST' } },
      });
    });
    await use(page);
  },
});
export { expect };

export async function openPath(page: Page, path: string) {
  await page.goto(path);
  if (!/^\/(seller|admin|finance|staff)(\/|$)/.test(path)) return;
  await page
    .getByLabel('Email address')
    .fill(
      `${path.startsWith('/admin') ? 'admin' : path.startsWith('/finance') ? 'finance' : path.startsWith('/staff') ? 'support' : 'seller'}@example.test`,
    );
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(path);
}

export async function signIn(
  page: Page,
  role: 'customer' | 'seller' | 'admin' | 'finance' | 'support',
) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(`${role}@example.test`);
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
}
