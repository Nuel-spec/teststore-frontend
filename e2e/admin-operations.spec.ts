import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import {
  AdminOperationsFixture,
  operationalOrderId,
  operationalPortionId,
} from '../src/test/admin-operations-fixtures';
const detail = `/admin/orders/${operationalOrderId}`;
async function install(page: Page, fixture = new AdminOperationsFixture()) {
  await page.route(
    /\/api\/v1\/admin\/(orders|fulfilment|returns)(?:\/|\?|$)/,
    async (route) => {
      const req = route.request(),
        body: unknown = req.method() === 'GET' ? undefined : req.postDataJSON();
      const r = fixture.handle(
        req.method(),
        req.url(),
        new Headers(req.headers()),
        body,
      );
      await route.fulfill({ status: r.status, json: r.json });
    },
  );
  return fixture;
}
async function review(
  page: Page,
  name = 'Fulfilment change',
  target?: string,
  reason?: string,
) {
  const f = page.getByRole('form', { name, exact: true });
  await expect(f.getByRole('button')).toBeEnabled();
  if (target)
    await f
      .getByRole('combobox', { name: 'Action', exact: true })
      .selectOption(target);
  if (reason)
    await f
      .getByRole('combobox', { name: 'Reason', exact: true })
      .selectOption(reason);
  await f
    .getByLabel('I reviewed the current records and operational evidence.')
    .check();
  await f.getByRole('button').click();
  await expect(
    page.getByRole('group', { name: 'Confirm operational change' }),
  ).toBeVisible();
}
async function confirm(page: Page) {
  await page
    .getByRole('button', { name: 'Confirm operation', exact: true })
    .click();
  await expect(page.getByText(/Operation recorded/)).toBeVisible();
}
async function request(
  page: Page,
  kind: 'return' | 'cancellation' = 'return',
  quantity = '1',
) {
  await page
    .getByText('Create return or cancellation request', { exact: true })
    .click();
  const f = page.getByRole('form', {
    name: 'Return or cancellation request',
    exact: true,
  });
  await f.getByLabel('Request kind').selectOption(kind);
  await f.getByLabel(/Requested units/).fill(quantity);
  await f
    .getByLabel('I reviewed the current records and operational evidence.')
    .check();
  await f.getByRole('button').click();
  await expect(
    page.getByRole('group', { name: 'Confirm operational change' }),
  ).toBeVisible();
}
async function refresh(page: Page) {
  await page
    .getByRole('button', { name: 'Refresh order and progress' })
    .click();
  await expect(
    page.getByText(/Current order and progress loaded/),
  ).toBeVisible();
}
async function screenshot(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: test.info().outputPath(name),
    fullPage: true,
    scale: 'css',
  });
}
test('known-ID order lookup and confirmed delivery steps preserve payment and snapshot totals', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, '/admin/orders');
  await expect(
    page.getByText(/marketplace-wide order or delivery queue is unavailable/),
  ).toBeVisible();
  await page.getByLabel('Order ID', { exact: true }).fill(operationalOrderId);
  await page.getByRole('button', { name: 'Open order' }).click();
  await expect(
    page.getByRole('heading', { name: 'Order snapshot' }),
  ).toBeVisible();
  await screenshot(page, 'm12-order.png');
  await page
    .getByRole('button', { name: 'Review fulfilment change', exact: true })
    .click();
  await expect(page.getByText(/Confirm you reviewed/)).toBeVisible();
  await review(page);
  await page.getByRole('button', { name: 'Cancel operation' }).click();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(0);
  for (const status of [
    'processing',
    'ready_for_handoff',
    'shipped',
    'delivered',
  ]) {
    await review(page, 'Fulfilment change', status);
    await confirm(page);
  }
  expect(fixture.order.status).toBe('paid');
  expect(fixture.progress.events).toHaveLength(4);
  await expect(
    page.getByRole('form', { name: 'Fulfilment change' }),
  ).toHaveCount(0);
  await screenshot(page, 'm12-delivered.png');
  expect(
    fixture.requests.every(
      (r) =>
        r.method !== 'GET' ||
        !['/api/v1/admin/orders', '/api/v1/admin/deliveries'].includes(
          new URL(r.url).pathname,
        ),
    ),
  ).toBe(true);
});
test('pickup path and selected-order ready/cancelled views avoid courier milestones', async ({
  page,
}) => {
  const fixture = new AdminOperationsFixture();
  fixture.order.fulfilment.kind = 'pickup';
  fixture.order.fulfilment.address = 'Synthetic pickup desk';
  fixture.setStatus('processing');
  await install(page, fixture);
  await openPath(page, detail);
  const action = page
    .getByRole('form', { name: 'Fulfilment change' })
    .getByRole('combobox', { name: 'Action', exact: true });
  await expect(action.getByRole('option', { name: 'Shipped' })).toHaveCount(0);
  await review(
    page,
    'Fulfilment change',
    'ready_for_pickup',
    'pickup_confirmed',
  );
  await confirm(page);
  await page
    .getByRole('navigation', { name: 'Order operations' })
    .getByRole('link', { name: 'Ready for pickup', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Ready-for-pickup portions' }),
  ).toBeVisible();
  await screenshot(page, 'm12-ready-for-pickup.png');
  await review(page, 'Fulfilment change', 'collected');
  await confirm(page);
  await expect(page.getByText(/No matching fulfilment portions/)).toBeVisible();
  expect(fixture.order.status).toBe('paid');
  await page
    .getByRole('navigation', { name: 'Order operations' })
    .getByRole('link', { name: 'Cancelled', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Cancelled portions' }),
  ).toBeVisible();
  await expect(page.getByText(/No matching fulfilment portions/)).toBeVisible();
});
test('unpaid expiry is reported truthfully and cannot be replayed as cancellation', async ({
  page,
}) => {
  const fixture = new AdminOperationsFixture();
  fixture.order.status = 'pending_payment';
  fixture.order.version = 1;
  fixture.progress.portions = [];
  fixture.expireOnChange = true;
  await install(page, fixture);
  await openPath(page, detail);
  await review(page, 'Unpaid order change', 'cancelled');
  await expect(
    page.getByText(/ends the unpaid order and releases/),
  ).toBeVisible();
  await confirm(page);
  await expect(page.getByText(/Operation recorded \(Expired\)/)).toBeVisible();
  expect(fixture.releases).toBe(1);
  await expect(
    page.getByRole('form', { name: 'Unpaid order change' }),
  ).toHaveCount(0);
});
test('lost creation response replays one request and approved return requires physical inspection', async ({
  page,
}) => {
  const fixture = new AdminOperationsFixture();
  fixture.setStatus('delivered');
  fixture.loseNext = true;
  await install(page, fixture);
  await openPath(page, detail);
  await expect(
    page.getByRole('heading', { name: 'Order snapshot' }),
  ).toBeVisible();
  await request(page);
  await page
    .getByRole('button', { name: 'Confirm operation', exact: true })
    .click();
  await expect(page.getByText(/Further operations are locked/)).toBeVisible();
  expect(fixture.progress.requests).toHaveLength(1);
  await page
    .getByRole('button', { name: 'Retry same request', exact: true })
    .click();
  await expect(page.getByText(/Operation recorded/)).toBeVisible();
  const writes = fixture.requests.filter((r) => r.method === 'POST');
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  await review(page, 'Return review', 'approved', 'eligible');
  await confirm(page);
  expect(fixture.stockRestorations).toBe(0);
  await screenshot(page, 'm12-approved-return.png');
  await review(page, 'Physical inspection', 'not_resellable', 'missing');
  await page.getByRole('button', { name: 'Confirm operation' }).click();
  await expect(page.getByText(/Missing goods cannot complete/)).toBeVisible();
  expect(fixture.progress.requests[0]?.status).toBe('approved');
  await refresh(page);
  await review(page, 'Physical inspection', 'resellable', 'inspection_passed');
  await confirm(page);
  expect(fixture.stockRestorations).toBe(1);
  expect(fixture.progress.requests[0]?.status).toBe('refund_pending');
  await expect(
    page.getByText(/Allocation and queue status do not prove/),
  ).toBeVisible();
  expect(fixture.progress.requests).toHaveLength(1);
  await screenshot(page, 'm12-refund-pending.png');
});
test('paid cancellation blocks progress and restores stock once without changing payment', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detail);
  await expect(
    page.getByRole('form', { name: 'Fulfilment change' }).getByRole('button'),
  ).toBeEnabled();
  await request(page, 'cancellation', '2');
  await confirm(page);
  await expect(
    page.getByRole('button', { name: 'Review fulfilment change', exact: true }),
  ).toBeDisabled();
  await review(page, 'Return review', 'approved', 'cancel_approved');
  await confirm(page);
  expect(fixture.order.status).toBe('paid');
  expect(fixture.progress.portions[0]?.status).toBe('cancelled');
  expect(fixture.stockRestorations).toBe(1);
  expect(fixture.progress.requests[0]?.status).toBe('refund_pending');
  await page
    .getByRole('navigation', { name: 'Order operations' })
    .getByRole('link', { name: 'Cancelled', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: `Portion ${operationalPortionId}` }),
  ).toBeVisible();
  await screenshot(page, 'm12-cancelled.png');
});
test('stale and uncertain fulfilment changes require read recovery and never blind retry', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detail);
  await review(page);
  fixture.setStatus('processing');
  await page.getByRole('button', { name: 'Confirm operation' }).click();
  await expect(page.getByText(/This portion changed elsewhere/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Retry same request' }),
  ).toHaveCount(0);
  await refresh(page);
  await review(page, 'Fulfilment change', 'shipped');
  fixture.loseNext = true;
  await page.getByRole('button', { name: 'Confirm operation' }).click();
  await expect(page.getByText(/Further operations are locked/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review fulfilment change', exact: true }),
  ).toBeDisabled();
  await refresh(page);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(2);
  expect(fixture.progress.portions[0]?.status).toBe('shipped');
  await expect(
    page
      .getByRole('form', { name: 'Fulfilment change' })
      .getByLabel(/I reviewed/),
  ).not.toBeChecked();
});
test('return queue pagination and status filters preserve deep-link context and membership', async ({
  page,
}) => {
  const fixture = new AdminOperationsFixture();
  const r = fixture.addRequest();
  r.id = '88888888-8888-4888-8888-000000000050';
  fixture.listOverride = Array.from({ length: 50 }, (_, i) => ({
    ...r,
    id: `88888888-8888-4888-8888-${i.toString().padStart(12, '0')}`,
    orderId: '99999999-9999-4999-8999-999999999999',
  })).concat(r);
  await install(page, fixture);
  await openPath(page, '/admin/returns?status=requested');
  await expect(page.getByText(/50 requests on this page/)).toBeVisible();
  await screenshot(page, 'm12-return-queue.png');
  await page.getByRole('link', { name: 'Next returns page' }).click();
  await expect(page.getByText(/1 requests on this page/)).toBeVisible();
  const query = new URL(page.url()).search;
  await page
    .getByRole('link', { name: `Review request ${r.id}`, exact: true })
    .click();
  await expect(page.getByRole('form', { name: 'Return review' })).toBeVisible();
  await expect(
    page.getByText(
      /Requested product quantities and supporting evidence are not returned/,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Back to returns queue' }),
  ).toHaveAttribute('href', `/admin/returns${query}`);
  await page.getByRole('link', { name: 'Back to returns queue' }).click();
  await page.getByLabel('Status on this page').selectOption('rejected');
  await expect(
    page.getByText(/No matching requests on this page/),
  ).toBeVisible();
  expect(
    fixture.requests
      .filter((r) => new URL(r.url).pathname === '/api/v1/admin/returns')
      .every((r) =>
        [...new URL(r.url).searchParams.keys()].every((k) => k === 'after'),
      ),
  ).toBe(true);
});
test('private contacts disappear after revoked access and non-admins never call operational APIs', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, detail);
  await expect(
    page.getByRole('heading', { name: 'Delivery details' }),
  ).toBeVisible();
  fixture.allowed = false;
  await page
    .getByRole('button', { name: 'Refresh order and progress' })
    .click();
  await expect(
    page.getByText(/Administrator permission is required/),
  ).toBeVisible();
  await expect(page.getByText('Synthetic Buyer', { exact: true })).toHaveCount(
    0,
  );
  const before = fixture.requests.length;
  await page.goto(detail);
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Access denied' }),
  ).toBeVisible();
  expect(fixture.requests).toHaveLength(before);
});
test('320px long snapshot and event values wrap and keyboard confirmation stays usable', async ({
  page,
}) => {
  const fixture = new AdminOperationsFixture();
  fixture.order.suborders[0]!.items[0]!.name = 'Synthetic'.repeat(16);
  fixture.order.fulfilment.estimate = 'Company'.repeat(24);
  fixture.setStatus('processing');
  await install(page, fixture);
  await page.setViewportSize({ width: 320, height: 740 });
  await openPath(page, detail);
  const f = page.getByRole('form', { name: 'Fulfilment change' });
  const check = f.getByLabel(
    'I reviewed the current records and operational evidence.',
  );
  await expect(check).toBeEnabled();
  await check.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('group', { name: 'Confirm operational change' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('link', { name: 'Storefront', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await screenshot(page, 'm12-confirmation-320.png');
});
