import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import {
  SellerOrdersFixture,
  sellerOrder,
} from '../src/test/seller-orders-fixtures';

const detailPath = `/seller/orders/${sellerOrder.suborderId}`;
async function install(page: Page, fixture = new SellerOrdersFixture()) {
  await page.route(/\/api\/v1\/seller\/orders(?:\/|\?|$)/, async (route) => {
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
  });
  return fixture;
}
async function confirm(page: Page) {
  await page.getByRole('button', { name: /Review change to/ }).click();
  await expect(
    page.getByRole('group', { name: 'Confirm preparation status' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Confirm status change' }).click();
}
test('seller confirms only preparation changes and sees purchased item values without customer contacts', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/seller/orders');
  await page
    .getByRole('link', { name: `Portion ${sellerOrder.suborderId}` })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Purchased items' }),
  ).toBeVisible();
  await expect(
    page.getByText(/Customer contact details are unavailable/),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Review change to Processing' })
    .focus();
  await page.keyboard.press('Enter');
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(0);
  await page.getByRole('button', { name: 'Keep current status' }).click();
  await confirm(page);
  await expect(page.getByRole('status')).toContainText(
    'Preparation status saved',
  );
  expect(fixture.requests.find((r) => r.method === 'PATCH')?.body).toEqual({
    status: 'processing',
    expectedVersion: 1,
    reasonCode: 'seller_ready',
  });
  await page.screenshot({
    path: test.info().outputPath('m09-order-detail.png'),
    fullPage: true,
  });
  await confirm(page);
  await expect(
    page.getByText(/No further seller preparation action/),
  ).toBeVisible();
  expect(fixture.portions[0]?.status).toBe('ready_for_handoff');
  expect(
    fixture.requests.every((r) =>
      new URL(r.url).pathname.startsWith('/api/v1/seller/orders'),
    ),
  ).toBe(true);
});
test('status filters and page cursors survive navigation and explain page-limited results', async ({
  page,
}) => {
  const fixture = new SellerOrdersFixture();
  fixture.portions = Array.from({ length: 51 }, (_, i) => {
    const portion = structuredClone(sellerOrder);
    const id = `88888888-8888-4888-8888-${i.toString().padStart(12, '0')}`;
    portion.suborderId = id;
    portion.snapshot.id = id;
    return portion;
  });
  await install(page, fixture);
  await openPath(page, '/seller/orders');
  await page.getByLabel('Status on this page').selectOption('cancelled');
  await expect(page).toHaveURL(/status=cancelled/);
  await expect(page.getByText(/No matching order portions/)).toBeVisible();
  await page.getByLabel('Status on this page').selectOption('all');
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/after=/);
  const link = page.getByRole('link', {
    name: `Portion ${fixture.portions[50]!.suborderId}`,
  });
  await link.click();
  await expect(
    page.getByRole('heading', { name: 'Purchased items' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to seller orders' }).click();
  await expect(page).toHaveURL(/after=/);
  await expect(link).toBeVisible();
  await page.getByRole('link', { name: 'First page' }).click();
  await expect(page).toHaveURL('/seller/orders');
  await page.screenshot({
    path: test.info().outputPath('m09-orders.png'),
    fullPage: true,
  });
});
test('stale changes and lost responses lock preparation until fresh review without automatic retries', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detailPath);
  await page.getByRole('button', { name: /Review change/ }).click();
  fixture.portions[0]!.version++;
  await page.getByRole('button', { name: 'Confirm status change' }).click();
  await expect(page.getByRole('alert')).toContainText('changed elsewhere');
  await expect(
    page.getByRole('button', { name: /Review change/ }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Refresh order portion' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Current order data loaded',
  );
  fixture.loseNext = true;
  await confirm(page);
  await expect(page.getByRole('alert')).toContainText(
    'Further changes are locked',
  );
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
  await page.getByRole('button', { name: 'Refresh order portion' }).click();
  await expect(
    page.getByRole('button', { name: 'Review change to Ready for handoff' }),
  ).toBeEnabled();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
});
test('read-only pickup and cancelled states fit 320px without forbidden actions or the prototype switcher', async ({
  page,
}) => {
  const fixture = new SellerOrdersFixture();
  fixture.portions[0]!.status = 'ready_for_pickup';
  await install(page, fixture);
  await page.setViewportSize({ width: 320, height: 740 });
  await openPath(page, detailPath);
  await expect(
    page.getByText('Ready for pickup', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Review change/ })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath('m09-ready-for-pickup.png'),
    fullPage: true,
  });
  fixture.portions[0]!.status = 'cancelled';
  await page.getByRole('button', { name: 'Refresh order portion' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: /cancel order|refund|ship order|collect/i,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Storefront', exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath('m09-cancelled.png'),
    fullPage: true,
  });
});
test('pending cancellation and revoked seller access block actions without exposing other owners', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detailPath);
  fixture.actionError = 'CANCELLATION_PENDING';
  await confirm(page);
  await expect(page.getByRole('alert')).toContainText(
    'cancellation or failed-delivery review',
  );
  fixture.approved = false;
  await page.getByRole('button', { name: 'Refresh order portion' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Seller approval is required',
  );
  await expect(
    page.getByRole('heading', { name: 'Purchased items' }),
  ).toHaveCount(0);
});
test('invalid links avoid requests and list errors recover without inventing a seller detail endpoint', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/seller/orders?after=invalid');
  await expect(page.getByRole('alert')).toContainText('invalid cursor');
  expect(fixture.requests).toHaveLength(0);
  await page.getByRole('link', { name: 'Back to first page' }).click();
  await expect(
    page.getByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  ).toBeVisible();
  fixture.readError = 'INTERNAL_ERROR';
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  await expect(
    page.getByRole('button', { name: 'Retry loading' }),
  ).toBeVisible();
  fixture.readError = null;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(
    page.getByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  ).toBeVisible();
  fixture.portions[0]!.snapshot.sellerId = sellerOrder.orderId;
  await page.getByRole('button', { name: 'Refresh orders' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'result could not be confirmed',
  );
  await expect(
    page.getByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  ).toHaveCount(0);
});
