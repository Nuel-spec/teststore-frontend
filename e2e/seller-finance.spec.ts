import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import {
  SellerFinanceFixture,
  emptyStatement,
  financePayout,
  financeSellerId,
} from '../src/test/seller-finance-fixtures';

async function install(page: Page, fixture = new SellerFinanceFixture()) {
  await page.route(
    /\/api\/v1\/seller\/(earnings|payouts|bank)(?:\/|\?|$)/,
    async (route) => {
      const request = route.request();
      const body: unknown =
        request.method() === 'GET' ? undefined : request.postDataJSON();
      const result = fixture.handle(
        request.method(),
        request.url(),
        new Headers(request.headers()),
        body,
      );
      await route.fulfill({ status: result.status, json: result.json });
    },
  );
  return fixture;
}
async function financeLink(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Seller finance' })
    .getByRole('link', { name, exact: true })
    .click();
}
async function bankFields(page: Page) {
  await page.getByLabel('Bank code').fill('058');
  await page.getByLabel('Account number').fill('0001234567');
  await page.getByLabel('Account name').fill('Synthetic Seller');
}
async function screenshot(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: test.info().outputPath(name), fullPage: true });
}
test('overview and statement show exact server balances and signed movements without invented metrics', async ({
  page,
}) => {
  const fixture = new SellerFinanceFixture();
  fixture.statement.grossMinor = '900719925474099312345';
  fixture.statement.entries[0]!.sellerDeltaMinor = '-1';
  await install(page, fixture);
  await openPath(page, '/seller');
  await expect(
    page.getByRole('heading', { name: 'Earnings overview' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Earnings balances' })
      .getByText('₦45,000.00', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Simulated records/)).toBeVisible();
  await expect(
    page.getByText(/Orders this month|Sales overview|Active products/),
  ).toHaveCount(0);
  await screenshot(page, 'm10-overview.png');
  await financeLink(page, 'Earnings statement');
  await expect(
    page.getByText('₦9,007,199,254,740,993,123.45', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('-₦0.01', { exact: true })).toBeVisible();
  await screenshot(page, 'm10-earnings.png');
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
});
test('ledger and payout cursor pages preserve balances and detail return navigation', async ({
  page,
}) => {
  const fixture = new SellerFinanceFixture(),
    entry = fixture.statement.entries[0]!;
  fixture.statement.entries = Array.from({ length: 51 }, (_, i) => ({
    ...entry,
    id: `88888888-8888-4888-8888-${i.toString().padStart(12, '0')}`,
    source: `capture:synthetic-${i}`,
  }));
  fixture.payouts = Array.from({ length: 51 }, (_, i) => {
    const id = `bbbbbbbb-bbbb-4bbb-8bbb-${i.toString().padStart(12, '0')}`;
    return { ...financePayout, id, reference: `lhp_${id}` };
  });
  await install(page, fixture);
  await openPath(page, '/seller/earnings');
  await page.getByRole('link', { name: 'Next statement page' }).click();
  await expect(
    page.getByText('capture:synthetic-50', { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Earnings balances' })
      .getByText('₦45,000.00', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'First statement page' }).click();
  await financeLink(page, 'Payments');
  await page.getByRole('link', { name: 'Next payout page' }).click();
  const cursorUrl = page.url();
  await page
    .getByRole('link', { name: fixture.payouts[50]!.reference, exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Payout record' }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Payments', exact: true })
    .click();
  await expect(page).toHaveURL(cursorUrl);
  await page.getByRole('link', { name: 'First payout page' }).click();
  await expect(page).toHaveURL('/seller/payouts');
});
test('bank setup requires keyboard-accessible masked confirmation and clears submitted fields', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/seller/settings/payment');
  await expect(
    page.getByText('No payout account has been submitted.'),
  ).toBeVisible();
  await bankFields(page);
  await page.getByRole('button', { name: 'Review account submission' }).focus();
  await page.keyboard.press('Enter');
  const confirmation = page.getByRole('group', {
    name: 'Confirm payout account',
  });
  await expect(confirmation).toContainText('Account ending 4567');
  await expect(confirmation).not.toContainText('0001234567');
  expect(
    fixture.requests.filter((request) => request.method === 'POST'),
  ).toHaveLength(0);
  await page.getByRole('button', { name: 'Keep current account' }).click();
  await page.getByRole('button', { name: 'Review account submission' }).click();
  await page
    .getByRole('button', { name: 'Confirm account submission' })
    .click();
  await expect(page.getByText(/Account submission recorded/)).toBeVisible();
  await expect(page.getByText('••••••4567', { exact: true })).toBeVisible();
  await expect(page.getByText('Status: Verified')).toBeVisible();
  await expect(
    page.getByText(/Finance approval has not been granted/),
  ).toBeVisible();
  await expect(page.getByLabel('Account number')).toHaveValue('');
  const post = fixture.requests.find((request) => request.method === 'POST');
  expect(post?.body).toEqual({
    bankCode: '058',
    accountNumber: '0001234567',
    accountName: 'Synthetic Seller',
  });
  expect(post?.headers.has('X-Guest-Token')).toBe(false);
  expect(post?.headers.has('X-Order-Token')).toBe(false);
  await screenshot(page, 'm10-payout-account.png');
});
test('uncertain bank submissions recover with the same key and body without duplicate replacements', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.loseNext = true;
  await openPath(page, '/seller/settings/payment');
  await bankFields(page);
  await page.getByRole('button', { name: 'Review account submission' }).click();
  await page
    .getByRole('button', { name: 'Confirm account submission' })
    .click();
  await expect(
    page.getByRole('group', { name: 'Recover account submission' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Discard saved retry after review' }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Retry same account submission' })
    .click();
  await expect(page.getByText(/Account submission recorded/)).toBeVisible();
  const posts = fixture.requests.filter((request) => request.method === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0]?.body).toEqual(posts[1]?.body);
  expect(posts[0]?.headers.get('Idempotency-Key')).toBe(
    posts[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.bankWrites).toBe(1);
});
test('payout review and reversal retain accounting flags and test-provider labels without transfer controls', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.payouts[0]!.provider = 'paystack_test';
  fixture.payouts[0]!.status = 'review';
  fixture.payouts[0]!.settled = true;
  fixture.payouts[0]!.reviewReason = 'PROVIDER_STATUS_REVIEW';
  await openPath(page, `/seller/payouts/${financePayout.id}`);
  await expect(page.getByText('Status: Review')).toBeVisible();
  await expect(
    page.getByText('Paid accounting recorded', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Test provider records/)).toBeVisible();
  await expect(page.getByText('not displayed')).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: /approve|reconcile|withdraw|send transfer/i,
    }),
  ).toHaveCount(0);
  fixture.payouts[0]!.status = 'reversed';
  fixture.payouts[0]!.restored = true;
  await page.getByRole('button', { name: 'Refresh payout status' }).click();
  await expect(page.getByText('Status: Reversed')).toBeVisible();
  await expect(page.getByText(/Accounting restoration recorded/)).toBeVisible();
  await screenshot(page, 'm10-payment-status.png');
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
});
test('configuration errors, foreign ownership and suspension never show fabricated or old balances', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.readError = 'PAYOUTS_NOT_CONFIGURED';
  await openPath(page, '/seller/earnings');
  await expect(page.getByRole('alert')).toContainText('not configured');
  await expect(page.getByText('₦0.00')).toHaveCount(0);
  fixture.readError = null;
  await page.getByRole('button', { name: 'Retry finance data' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Earnings balances' })
      .getByText('₦45,000.00', { exact: true }),
  ).toBeVisible();
  fixture.statement.sellerId = financePayout.id;
  await page.getByRole('button', { name: 'Refresh earnings' }).click();
  await expect(
    page.getByRole('button', { name: 'Retry finance data' }),
  ).toBeVisible();
  await expect(page.getByText('₦45,000.00')).toHaveCount(0);
  fixture.statement.sellerId = financeSellerId;
  fixture.approved = false;
  await page.getByRole('button', { name: 'Retry finance data' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Seller approval is required',
  );
});
test('invalid cursors avoid requests while genuine empty statements and payouts remain usable', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.statement = structuredClone(emptyStatement);
  fixture.payouts = [];
  await openPath(page, '/seller/earnings?after=invalid');
  await expect(page.getByRole('alert')).toContainText('invalid cursor');
  expect(fixture.requests).toHaveLength(0);
  await page
    .getByRole('link', { name: 'Back to first statement page' })
    .click();
  await expect(page.getByText('No ledger entries on this page.')).toBeVisible();
  await financeLink(page, 'Payments');
  await expect(page.getByText('No payouts on this page.')).toBeVisible();
  await financeLink(page, 'Payout account');
  await expect(
    page.getByText('No payout account has been submitted.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Review account submission' }).click();
  await expect(
    page.getByText('Enter a bank code of 3 to 12 digits.'),
  ).toBeVisible();
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
});
test('financial pages and large balances fit 320px without the prototype area switcher', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.statement.grossMinor = '900719925474099312345';
  await page.setViewportSize({ width: 320, height: 740 });
  await openPath(page, '/seller/earnings');
  await expect(
    page.getByText('₦9,007,199,254,740,993,123.45', { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await financeLink(page, 'Payout account');
  await expect(
    page.getByRole('button', { name: 'Review account submission' }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('link', { name: 'Storefront', exact: true }),
  ).toHaveCount(0);
  await screenshot(page, 'm10-finance-320.png');
});
