import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test, expect, openPath } from './fixtures';
import {
  StaffBusinessFixture,
  financeSellerId,
  financePayout,
  imageBase64,
} from '../src/test/staff-business-fixtures';
import { sellerProduct } from '../src/test/seller-catalogue-fixtures';
async function install(page: Page, fixture = new StaffBusinessFixture()) {
  await page.route('**/api/v1/categories', (route) =>
    route.fulfill({
      json: { data: fixture.categories.filter((c) => c.active) },
    }),
  );
  await page.route(
    /\/api\/v1\/(admin\/(products|categories|earnings|commission|payouts|reports)|finance\/)(?:.*)/,
    async (route) => {
      const r = route.request();
      if (
        r.method() === 'GET' &&
        /\/products\/[^/]+\/images\/[^/]+$/.test(new URL(r.url()).pathname)
      ) {
        await route.fulfill({
          body: Buffer.from(imageBase64, 'base64'),
          contentType: 'image/webp',
        });
        return;
      }
      const body: unknown =
        r.method() === 'GET'
          ? undefined
          : r.headers()['content-type']?.startsWith('application/json')
            ? r.postDataJSON()
            : r.postDataBuffer();
      const result = fixture.handle(
        r.method(),
        r.url(),
        new Headers(r.headers()),
        body,
      );
      await route.fulfill(
        result.text !== undefined
          ? {
              status: result.status,
              body: result.text,
              contentType: 'text/csv',
            }
          : result.status === 204
            ? { status: 204 }
            : { status: result.status, json: result.json },
      );
    },
  );
  return fixture;
}
async function review(
  page: Page,
  name: string,
  values: Record<string, string> = {},
) {
  const f = page.getByRole('form', { name, exact: true });
  await expect(f.getByRole('button')).toBeEnabled();
  for (const [label, value] of Object.entries(values)) {
    if (label === 'Decision') {
      await f
        .getByRole('combobox', { name: label, exact: true })
        .selectOption(value);
      continue;
    }
    const input = f.getByLabel(label, { exact: true });
    if (await input.evaluate((el) => el.tagName === 'SELECT'))
      await input.selectOption(value);
    else await input.fill(value);
  }
  await f.getByRole('checkbox').check();
  await f.getByRole('button').click();
  await expect(
    page.getByRole('group', { name: 'Confirm financial operation' }),
  ).toBeVisible();
}
async function confirm(page: Page) {
  await page
    .getByRole('button', { name: 'Confirm financial operation', exact: true })
    .click();
}
async function saved(page: Page) {
  await expect(
    page.getByText(
      'Financial operation recorded. Current data has been refreshed.',
      { exact: true },
    ),
  ).toBeVisible();
}
const report =
  '/admin/reports?kind=sales&provider=fake&from=2026-11-01T00%3A00%3A00Z&to=2026-11-16T00%3A00%3A00Z';
test('admin publication is confirmed and content replacement returns company product to draft', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, `/admin/catalogue/${sellerProduct.id}/edit`);
  await page
    .getByRole('button', { name: 'Review publication', exact: true })
    .click();
  expect(fixture.requests.some((r) => r.method === 'PATCH')).toBe(false);
  await page
    .getByRole('button', { name: 'Cancel publication', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Review publication', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm publication', exact: true })
    .click();
  await expect(page.getByText(/Change saved/)).toBeVisible();
  expect(fixture.catalogue.products[0]?.published).toBe(true);
  await expect(
    page.getByRole('button', { name: 'Save product changes' }),
  ).toBeEnabled();
  await page
    .getByLabel('Product name', { exact: true })
    .fill('Synthetic updated company product');
  await page.getByRole('button', { name: 'Save product changes' }).click();
  await expect(page.getByText(/Change saved/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review publication', exact: true }),
  ).toBeEnabled();
  expect(fixture.catalogue.products[0]?.published).toBe(false);
  expect(fixture.catalogue.products[0]?.sellerId).toBeNull();
  await page.screenshot({
    path: test.info().outputPath('m13-catalogue.png'),
    fullPage: true,
  });
});
test('active category creation and deactivation require reviewed confirmation', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/admin/categories');
  const f = page.getByRole('form', { name: 'Create category', exact: true });
  await expect(f.getByRole('button')).toBeEnabled();
  await f
    .getByLabel('Category name', { exact: true })
    .fill('Synthetic accessories');
  await f
    .getByLabel('Category slug', { exact: true })
    .fill('synthetic-accessories');
  await f.getByRole('checkbox').check();
  await f.getByRole('button').click();
  expect(fixture.categories).toHaveLength(2);
  await page
    .getByRole('button', { name: 'Confirm category', exact: true })
    .click();
  await expect(page.getByText(/Category saved/)).toBeVisible();
  const edit = page.getByRole('form', {
    name: 'Edit category Synthetic accessories',
    exact: true,
  });
  await expect(edit.getByRole('button')).toBeEnabled();
  await edit.getByLabel('Active category', { exact: true }).uncheck();
  await edit
    .getByLabel('I reviewed category availability and affected products.', {
      exact: true,
    })
    .check();
  await edit.getByRole('button').click();
  await page
    .getByRole('button', { name: 'Confirm category', exact: true })
    .click();
  await expect(edit).toHaveCount(0);
  expect(
    fixture.categories.find((c) => c.slug === 'synthetic-accessories')?.active,
  ).toBe(false);
});
test('distinct finance user approves bank and payout then reconciles original reference', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/finance/banks');
  await review(page, 'Bank decision 4567', { Decision: 'approved' });
  await confirm(page);
  await saved(page);
  expect(fixture.banks[0]?.status).toBe('approved');
  await openPath(page, '/admin/finance/payouts/new');
  await review(page, 'Payout request', {
    'Seller ID': financeSellerId,
    'Amount (NGN)': '1000.01',
  });
  expect(fixture.creations.size).toBe(0);
  await confirm(page);
  await expect(
    page.getByRole('heading', {
      name: 'lhp_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('form', { name: 'Payout decision', exact: true }),
  ).toHaveCount(0);
  await openPath(page, '/finance/payouts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  await review(page, 'Payout decision', { Decision: 'approved' });
  await confirm(page);
  await saved(page);
  await page
    .getByRole('button', {
      name: 'Review original-reference reconciliation',
      exact: true,
    })
    .click();
  await confirm(page);
  await saved(page);
  await expect(
    page.getByRole('form', { name: 'Payout decision', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', {
      name: 'Review original-reference reconciliation',
      exact: true,
    })
    .click();
  await confirm(page);
  await saved(page);
  expect(
    fixture.payouts.find((p) => p.id.startsWith('aaaaaaaa'))?.settled,
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('m13-finance.png'),
    fullPage: true,
  });
});
test('lost payout creation retains identical key without duplicate reservation', async ({
  page,
}) => {
  const fixture = new StaffBusinessFixture();
  fixture.banks[0]!.status = 'approved';
  fixture.loseNext = true;
  await install(page, fixture);
  await openPath(page, '/admin/finance/payouts/new');
  await review(page, 'Payout request', {
    'Seller ID': financeSellerId,
    'Amount (NGN)': '1000',
  });
  await confirm(page);
  await page
    .getByRole('button', { name: 'Retry same payout request', exact: true })
    .click();
  await expect(
    page.getByRole('heading', {
      name: 'lhp_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      exact: true,
    }),
  ).toBeVisible();
  const writes = fixture.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.statement.reservedMinor).toBe('100000');
});
test('report pages preserve exact complete totals and CSV contains all 51 server rows', async ({
  page,
}) => {
  const fixture = new StaffBusinessFixture();
  fixture.reportPages = true;
  await install(page, fixture);
  await openPath(page, report.replace('kind=sales', 'kind=earnings'));
  await expect(
    page.getByRole('heading', { name: 'Earnings report', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('₦9,007,199,254,740,993,123.45', { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Next report page', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Next report page', exact: true }),
  ).toHaveCount(0);
  const downloadPromise = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download complete CSV', exact: true })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('earnings-fake.csv');
  const path = await download.path();
  if (!path) throw new Error('Missing CSV artifact');
  const csv = await readFile(path, 'utf8');
  expect(csv.trim().split('\r\n')).toHaveLength(52);
  expect(csv).toContain("'=SYNTHETIC_FORMULA");
  const request = fixture.requests.find(
    (r) => new URL(r.url).searchParams.get('format') === 'csv',
  );
  expect(new URL(request!.url).searchParams.has('after')).toBe(false);
  await page.screenshot({
    path: test.info().outputPath('m13-reports.png'),
    fullPage: true,
  });
});
test('bounded CSV failure produces no partial download and narrow report layout scrolls within table', async ({
  page,
}) => {
  const fixture = new StaffBusinessFixture();
  fixture.exportTooLarge = true;
  await install(page, fixture);
  await page.setViewportSize({ width: 320, height: 760 });
  await openPath(page, report);
  await expect(
    page.getByRole('heading', { name: 'Sales report', exact: true }),
  ).toBeVisible();
  let downloads = 0;
  page.on('download', () => downloads++);
  await page
    .getByRole('button', { name: 'Download complete CSV', exact: true })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: /5,000|5000|smaller|narrow/i }),
  ).toBeVisible();
  expect(downloads).toBe(0);
  expect(
    await page
      .getByRole('region', { name: 'Scrollable report rows' })
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('m13-report-320.png'),
    fullPage: true,
  });
});
test('stale finance decision locks further operations until refreshed review', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, `/finance/payouts/${financePayout.id}`);
  await review(page, 'Payout decision', { Decision: 'approved' });
  fixture.payouts[0]!.version++;
  await confirm(page);
  await expect(
    page.getByText(/Further financial operations are locked/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review payout decision', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Refresh finance records', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Review payout decision', exact: true }),
  ).toBeEnabled();
});
