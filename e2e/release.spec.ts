import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, openPath } from './fixtures';
import { M14Fixture, m14Ids } from '../src/test/m14-fixtures';
import { StaffBusinessFixture } from '../src/test/staff-business-fixtures';
import type { Page } from '@playwright/test';
async function installStaff(page: Page) {
  const f = new M14Fixture();
  await page.route(
    /\/api\/v1\/(support\/threads|admin\/(banners|reviews|marketing|notifications))(?:.*)/,
    async (route) => {
      const r = route.request(),
        body: unknown = r.method() === 'GET' ? undefined : r.postDataJSON(),
        result = f.handle(r.method(), r.url(), new Headers(r.headers()), body);
      await route.fulfill({ status: result.status, json: result.json });
    },
  );
  return f;
}
async function installFinance(page: Page) {
  const f = new StaffBusinessFixture();
  await page.route(
    /\/api\/v1\/(admin\/(earnings|commission|payouts|reports)|finance\/)(?:.*)/,
    async (route) => {
      const r = route.request(),
        body: unknown = r.method() === 'GET' ? undefined : r.postDataJSON(),
        result = f.handle(r.method(), r.url(), new Headers(r.headers()), body);
      await route.fulfill({ status: result.status, json: result.json });
    },
  );
}
const accessibilityPaths = [
  ['/', 'Great products, closer to home.'],
  ['/login', 'Sign in to your account'],
  ['/shop', 'Marketplace'],
  ['/seller/products', 'Your products'],
  ['/admin/finance', 'Payout requests'],
  ['/finance', 'Payout requests'],
  ['/admin/content/reviews', `Review ${m14Ids.review}`],
  [`/staff/support/${m14Ids.thread}`, 'Synthetic support question'],
];
for (const [path, ready] of accessibilityPaths) {
  test(`release accessibility: ${path}`, async ({ page }, info) => {
    await installStaff(page);
    await installFinance(page);
    await openPath(page, path!);
    await expect(
      page.getByRole('heading', { name: ready!, exact: true }).last(),
    ).toBeVisible();
    if (path?.includes('support/'))
      await expect(
        page.getByRole('button', { name: 'Send reply' }),
      ).toBeEnabled();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const summary = {
      url: path,
      violations: results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        targets: v.nodes.map((n) => n.target),
      })),
      manualReview: results.incomplete.map((v) => v.id),
    };
    await info.attach('accessibility.json', {
      body: JSON.stringify(summary, null, 2),
      contentType: 'application/json',
    });
    expect(summary.violations).toEqual([]);
  });
}
test('release access expiry rotates once and keeps credentials out of browser storage', async ({
  page,
}) => {
  let refreshes = 0,
    meReads = 0;
  await page.route('**/api/v1/auth/refresh', (route) => {
    refreshes++;
    return route.fulfill({
      json: {
        data: {
          accessToken: 'a'.repeat(42) + 'b',
          refreshToken: 'r'.repeat(42) + 'b',
          tokenType: 'Bearer',
          expiresIn: 900,
        },
      },
    });
  });
  await page.route('**/api/v1/me', (route) => {
    meReads++;
    return meReads === 1
      ? route.fulfill({
          status: 401,
          json: { error: { code: 'UNAUTHENTICATED' } },
        })
      : route.fulfill({
          json: {
            data: {
              id: m14Ids.actor,
              email: 'admin@example.test',
              name: 'Synthetic administrator',
              verified: true,
              role: 'administrator',
            },
          },
        });
  });
  await openPath(page, '/admin/finance');
  await expect(
    page.getByRole('heading', { name: 'Payout requests' }),
  ).toBeVisible();
  expect(refreshes).toBe(1);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  }));
  expect([...storage.local, ...storage.session]).toEqual([]);
  expect(page.url()).not.toMatch(/accessToken|refreshToken/);
});
test('release uncertain refresh fails closed without repeated token rotation', async ({
  page,
}) => {
  let refreshes = 0;
  await page.route('**/api/v1/me', (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: 'UNAUTHENTICATED' } },
    }),
  );
  await page.route('**/api/v1/auth/refresh', (route) => {
    refreshes++;
    return route.abort('failed');
  });
  await page.goto('/admin/finance');
  await page.getByLabel('Email address').fill('admin@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to your account' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Payout requests' }),
  ).toHaveCount(0);
  await expect.poll(() => refreshes).toBe(1);
});
for (const [role, path] of [
  ['customer', '/admin/content'],
  ['seller', '/admin/finance'],
  ['finance', '/staff/support'],
  ['support', '/admin/reports'],
]) {
  test(`release role isolation: ${role} cannot enter ${path}`, async ({
    page,
  }) => {
    let privateCalls = 0;
    await page.route(
      /\/api\/v1\/(admin\/|finance\/|support\/threads)/,
      (route) => {
        privateCalls++;
        return route.fulfill({
          status: 403,
          json: { error: { code: 'FORBIDDEN' } },
        });
      },
    );
    await page.goto(path!);
    await page.getByLabel('Email address').fill(`${role}@example.test`);
    await page
      .getByLabel('Password', { exact: true })
      .fill('Synthetic password 123!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Access denied' }),
    ).toBeVisible();
    expect(privateCalls).toBe(0);
  });
}
test('release lazy route failure presents a recoverable page instead of a blank screen', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Great products, closer to home.' }),
  ).toBeVisible();
  await page.route('**/assets/*.js', (route) => route.abort('failed'));
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Browse products', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Something went wrong' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Return to storefront' }),
  ).toHaveAttribute('href', '/');
});
test('release initial graph defers staff routes and records local browser timings', async ({
  page,
}, info) => {
  const manifest = z
    .record(
      z.string(),
      z.object({
        file: z.string(),
        imports: z.array(z.string()).optional(),
        isEntry: z.boolean().optional(),
      }),
    )
    .parse(JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8')));
  const privateFiles = Object.entries(manifest)
    .filter(([key]) =>
      /features\/(admin-finance|admin-operations|admin-sellers|staff-support)\//.test(
        key,
      ),
    )
    .map(([, v]) => v.file);
  expect(privateFiles.length).toBeGreaterThan(0);
  const loaded: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') loaded.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Great products, closer to home.' }),
  ).toBeVisible();
  expect(privateFiles.filter((file) => loaded.includes('/' + file))).toEqual(
    [],
  );
  const timing = await page.evaluate(() => ({
    navigation: performance
      .getEntriesByType('navigation')
      .map((v) => v.toJSON()),
    paint: performance
      .getEntriesByType('paint')
      .map((v) => ({ name: v.name, startTime: v.startTime })),
  }));
  await info.attach('local-browser-timing.json', {
    body: JSON.stringify(
      {
        scope: 'Local synthetic server; not staging or provider latency.',
        timing,
      },
      null,
      2,
    ),
    contentType: 'application/json',
  });
});
