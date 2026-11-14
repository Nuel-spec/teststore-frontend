import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { CheckoutFixture, optionId } from '../src/test/checkout-fixtures';
import { mockProduct } from '../src/test/catalogue-fixtures';

async function install(page: Page, fixture: CheckoutFixture) {
  await page.route(
    /\/api\/v1\/(checkout|orders|payments|baskets|me\/addresses)(?:\/|\?|$)/,
    async (route) => {
      const request = route.request();
      const reply = fixture.handle(
        request.method(),
        new URL(request.url()).pathname,
        new Headers(request.headers()),
        request.postDataJSON(),
      );
      return route.fulfill({ status: reply.status, json: reply.json });
    },
  );
}
async function start(page: Page) {
  await page.goto(`/products/${mockProduct.id}`);
  await page
    .getByRole('button', { name: 'Add to basket', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Added to your basket');
  await page.getByRole('link', { name: 'View basket' }).click();
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await page.getByLabel('Delivery or pickup').selectOption(optionId);
  await page.getByLabel('Recipient name').fill('Synthetic Buyer');
  await page.getByLabel('Phone number').fill('+2348000000000');
  await page.getByLabel('Street address').fill('1 Synthetic Street');
  await page.getByRole('button', { name: 'Review quote', exact: true }).click();
}
async function place(page: Page) {
  await page.getByRole('button', { name: /Place order/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Complete your payment' }),
  ).toBeVisible();
  await page.getByLabel('Email for payment receipt').fill('guest@example.test');
  await page.getByRole('button', { name: 'Prepare online payment' }).click();
}
test('guest checkout and server-verified fake receipt work at desktop and mobile widths', async ({
  page,
}, info) => {
  const fixture = new CheckoutFixture();
  await install(page, fixture);
  await start(page);
  await expect(
    page.getByRole('complementary', { name: 'Order summary' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Place order/ })).toBeVisible();
  const width = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
  await page.screenshot({
    path: info.outputPath('quote-review.png'),
    fullPage: true,
  });
  await place(page);
  await expect(page.getByText(/FAKE provider/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Open secure/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Check payment status' }).click();
  await expect(
    page.getByRole('link', { name: 'Download JSON receipt' }),
  ).toBeVisible();
  await expect(page.getByText(/FAKE receipt/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download JSON receipt' }).click();
  expect((await download).suggestedFilename()).toMatch(/^receipt-.*\.json$/);
  const payment = fixture.requests.find((request) =>
    request.path.endsWith('/initialize'),
  );
  expect(payment?.headers.has('x-order-token')).toBe(true);
  expect(payment?.headers.has('authorization')).toBe(false);
  expect(payment?.headers.has('x-guest-token')).toBe(false);
});
test('pending and review payment states never show a paid receipt', async ({
  page,
}) => {
  const fixture = new CheckoutFixture();
  fixture.verifyState = 'pending';
  await install(page, fixture);
  await start(page);
  await place(page);
  await page.getByRole('button', { name: 'Check payment status' }).click();
  await expect(page.getByText(/Payment remains pending/)).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Download JSON receipt' }),
  ).toHaveCount(0);
  fixture.verifyState = 'review';
  await page.getByRole('button', { name: 'Check payment status' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your payment needs support review' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Download JSON receipt' }),
  ).toHaveCount(0);
});
test('stale checkout quotes keep order creation unavailable', async ({
  page,
}) => {
  const fixture = new CheckoutFixture();
  fixture.quoteError = 'QUOTE_STALE';
  await install(page, fixture);
  await start(page);
  await expect(page.getByRole('alert')).toContainText(
    'Prices, availability or delivery settings changed',
  );
  await expect(page.getByRole('button', { name: /Place order/ })).toHaveCount(
    0,
  );
  expect(
    fixture.requests.some((request) => request.path === '/api/v1/orders'),
  ).toBe(false);
});
test('keyboard entry validates an address and focuses the payment route on navigation', async ({
  page,
}) => {
  const fixture = new CheckoutFixture();
  await install(page, fixture);
  await page.goto(`/products/${mockProduct.id}`);
  await page
    .getByRole('button', { name: 'Add to basket', exact: true })
    .click();
  await page.getByRole('link', { name: 'View basket' }).click();
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await page.getByLabel('Delivery or pickup').selectOption(optionId);
  await page.getByRole('button', { name: 'Review quote', exact: true }).click();
  await expect(page.getByText('Enter the recipient name.')).toBeVisible();
  await expect(page.getByLabel('Recipient name')).toBeFocused();
  await page.getByLabel('Recipient name').fill('Synthetic Buyer');
  await page.keyboard.press('Tab');
  await page.keyboard.type('+2348000000000');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1 Synthetic Street');
  await page.getByRole('button', { name: 'Review quote', exact: true }).click();
  await page.getByRole('button', { name: /Place order/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Complete your payment' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
});
test('guest order access ends after reload and cannot be spoofed by a success redirect', async ({
  page,
}) => {
  const fixture = new CheckoutFixture();
  await install(page, fixture);
  await start(page);
  await place(page);
  const current = new URL(page.url());
  current.searchParams.set('status', 'success');
  current.searchParams.set('reference', fixture.payment.reference);
  await page.goto(current.toString());
  await expect(page.getByRole('alert')).toContainText(
    'Access could not be verified',
  );
  await expect(
    page.getByRole('link', { name: 'Download JSON receipt' }),
  ).toHaveCount(0);
});
