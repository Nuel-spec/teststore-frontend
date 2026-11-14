import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { BasketFixture, mockWebP } from '../src/test/basket-fixtures';
import { mockProduct } from '../src/test/catalogue-fixtures';

async function install(page: Page, fixture: BasketFixture) {
  await page.route(/\/api\/v1\/baskets(?:\/|\?|$)/, async (route) => {
    const request = route.request();
    const body: unknown = request.postDataJSON();
    const reply = fixture.handle(
      request.method(),
      new URL(request.url()).pathname,
      new Headers(request.headers()),
      body,
    );
    await route.fulfill({ status: reply.status, json: reply.json });
  });
  await page.route(`**/api/v1/products/${mockProduct.id}`, (route) =>
    route.fulfill({
      json: {
        data: {
          ...mockProduct,
          images: [
            {
              id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
              alt: 'First product view',
            },
            {
              id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
              alt: 'Second product view',
            },
          ],
        },
      },
    }),
  );
  await page.route('**/api/v1/products/*/images/*', (route) =>
    route.fulfill({
      contentType: 'image/webp',
      body: Buffer.from(mockWebP, 'base64'),
    }),
  );
}
async function add(page: Page) {
  await page.goto(`/products/${mockProduct.id}`);
  await page
    .getByRole('button', { name: 'Add to basket', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Added to your basket');
}
async function loginFromBasket(page: Page) {
  await page
    .locator('.basket-session-note')
    .getByRole('link', { name: 'Sign in', exact: true })
    .click();
  await page.getByLabel('Email address').fill('customer@example.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill('Synthetic password 123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/basket');
}

test('product gallery, guest add, quantity update and removal are accessible and responsive', async ({
  page,
}, info) => {
  const fixture = new BasketFixture();
  await install(page, fixture);
  await page.route(/\/api\/v1\/products(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        data: { items: [mockProduct], page: 1, limit: 12, hasMore: false },
      },
    }),
  );
  await page.goto('/shop');
  await page.getByRole('link', { name: mockProduct.name, exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: mockProduct.name }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: mockProduct.name }),
  ).toBeInViewport();
  await page.getByRole('button', { name: 'View image 2' }).click();
  await expect(
    page.getByRole('img', { name: 'Second product view' }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath('product-detail.png'),
    fullPage: true,
  });
  await page.getByLabel('Quantity to add').fill('2');
  await page
    .getByRole('button', { name: 'Add to basket', exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText('Added to your basket');
  await page.getByRole('link', { name: 'View basket', exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Your basket' }),
  ).toBeInViewport();
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.getByLabel(`Quantity for ${mockProduct.name}`)).toHaveValue(
    '2',
  );
  await expect(
    page.getByRole('link', { name: 'Basket (2)', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('basket.png'),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel(`Quantity for ${mockProduct.name}`).fill('3');
  await page.getByRole('button', { name: 'Update quantity' }).click();
  await expect(
    page.getByRole('link', { name: 'Basket (3)', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: `Remove ${mockProduct.name}`, exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Your basket is empty' }),
  ).toBeVisible();
  expect(fixture.creates).toBe(1);
  expect(
    fixture.requests.every((request) => !(request.guest && request.bearer)),
  ).toBe(true);
});

test('guest merge is explicit and customer basket survives a new signed-in visit', async ({
  page,
}) => {
  const fixture = new BasketFixture();
  await install(page, fixture);
  await add(page);
  const guestItem = fixture.guest.items[0];
  if (!guestItem) throw new Error('Synthetic fixture missing');
  guestItem.priceChanged = true;
  guestItem.currentPriceMinor = mockProduct.priceMinor + 100;
  await page.getByRole('link', { name: 'View basket', exact: true }).click();
  await loginFromBasket(page);
  const transfer = page.getByRole('button', {
    name: 'Transfer guest items to my account basket',
  });
  await expect(transfer).toBeVisible();
  expect(fixture.consumed).toBe(false);
  expect(fixture.customer.items).toHaveLength(0);
  await page
    .getByText('Review guest items before transfer', { exact: true })
    .click();
  await page.getByRole('button', { name: 'Accept current price' }).click();
  await expect(
    page.getByRole('button', { name: 'Accept current price' }),
  ).not.toBeVisible();
  await transfer.click();
  await expect(page.getByRole('status')).toContainText(
    'Guest items transferred',
  );
  expect(fixture.consumed).toBe(true);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Your basket is empty' }),
  ).toBeVisible();
  await loginFromBasket(page);
  await expect(page.getByLabel(`Quantity for ${mockProduct.name}`)).toHaveValue(
    '1',
  );
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
  const transferRequest = fixture.requests.find((request) =>
    request.path.endsWith('/merge'),
  );
  expect(transferRequest?.bearer).toBe(true);
  expect(transferRequest?.guest).toBe(false);
});

test('an uncertain write retries the same operation without duplicating units', async ({
  page,
}) => {
  const fixture = new BasketFixture();
  await install(page, fixture);
  let loseReply = true;
  await page.route('**/api/v1/baskets/items', (route) => {
    const request = route.request();
    const reply = fixture.handle(
      request.method(),
      new URL(request.url()).pathname,
      new Headers(request.headers()),
      request.postDataJSON(),
    );
    if (loseReply) {
      loseReply = false;
      return route.abort('failed');
    }
    return route.fulfill({ status: reply.status, json: reply.json });
  });
  await page.goto(`/products/${mockProduct.id}`);
  await page
    .getByRole('button', { name: 'Add to basket', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Retry same change' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry same change' }).click();
  await expect(page.getByRole('status')).toContainText('Added to your basket');
  const writes = fixture.requests.filter((request) =>
    request.path.endsWith('/items'),
  );
  expect(writes).toHaveLength(2);
  expect(writes[0]?.key).toBe(writes[1]?.key);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(fixture.guest.items[0]?.quantity).toBe(1);
  expect(fixture.guest.version).toBe(2);
});

test('changed prices need confirmation and unavailable items can be removed', async ({
  page,
}) => {
  const fixture = new BasketFixture();
  await install(page, fixture);
  await add(page);
  const item = fixture.guest.items[0];
  if (!item) throw new Error('Synthetic fixture missing');
  item.priceChanged = true;
  item.currentPriceMinor = mockProduct.priceMinor + 100;
  item.quantity = 2;
  item.available = false;
  fixture.guest.itemsSubtotalMinor = null;
  await page.getByRole('link', { name: 'View basket', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Accept current price' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Update quantity' }),
  ).toBeDisabled();
  await page.getByLabel(`Quantity for ${mockProduct.name}`).fill('1');
  await page.getByRole('button', { name: 'Accept current price' }).click();
  await expect(
    page.getByRole('button', { name: 'Accept current price' }),
  ).not.toBeVisible();
  const remaining = fixture.guest.items[0];
  if (!remaining) throw new Error('Synthetic fixture missing');
  remaining.name = null;
  remaining.currentPriceMinor = null;
  remaining.available = false;
  fixture.guest.itemsSubtotalMinor = null;
  await page.getByRole('button', { name: 'Refresh basket' }).click();
  await page.getByRole('button', { name: 'Remove Unavailable item 1' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your basket is empty' }),
  ).toBeVisible();
});

test('out-of-stock, malformed and missing product pages never create a basket', async ({
  page,
}) => {
  const fixture = new BasketFixture();
  await install(page, fixture);
  await page.route(`**/api/v1/products/${mockProduct.id}`, (route) =>
    route.fulfill({ json: { data: { ...mockProduct, stock: 0, images: [] } } }),
  );
  await page.goto(`/products/${mockProduct.id}`);
  await expect(
    page.getByRole('button', { name: 'Add to basket', exact: true }),
  ).toBeDisabled();
  await page.goto('/products/invalid-id');
  await expect(
    page.getByRole('heading', { name: 'Product unavailable' }),
  ).toBeVisible();
  await page.route(`**/api/v1/products/${mockProduct.id}`, (route) =>
    route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } }),
  );
  await page.goto(`/products/${mockProduct.id}`);
  await expect(page.getByRole('alert')).toContainText('no longer available');
  expect(fixture.creates).toBe(0);
});
