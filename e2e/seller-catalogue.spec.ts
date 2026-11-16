import type { Page } from '@playwright/test';
import { test, expect, openPath } from './fixtures';
import {
  SellerCatalogueFixture,
  sellerProduct,
  imageBase64,
  syntheticImage,
} from '../src/test/seller-catalogue-fixtures';

const editPath = `/seller/products/${sellerProduct.id}/edit`;

test('file-picker focus recheck preserves the selected image but revoked access removes the editor', async ({
  page,
}) => {
  const fixture = await install(page);
  let reads = 0;
  let suspended = false;
  let release = () => {};
  const recheck = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/sellers/me/capabilities', async (route) => {
    reads++;
    if (reads > 1) await recheck;
    await route.fulfill({
      json: {
        data: {
          sellerId: sellerProduct.sellerId,
          status: suspended ? 'suspended' : 'approved',
          canSell: !suspended,
        },
      },
    });
  });
  await openPath(page, editPath);
  const input = page.getByLabel('Product image file');
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: 'focus-selection.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from(imageBase64, 'base64'),
  });
  await page
    .getByLabel('Image alternative text')
    .fill('Image retained after file picker');
  const original = await input.elementHandle();
  // Native file dialogs blur the window, then focus it again when they close.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByText('Checking seller access…')).toBeVisible();
  await expect(input).toBeHidden();
  release();
  await expect(input).toBeVisible();
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  await expect
    .poll(() =>
      input.evaluate((node: HTMLInputElement) =>
        Array.from(node.files ?? [], (file) => file.name),
      ),
    )
    .toEqual(['focus-selection.webp']);
  await expect(
    page.getByText('focus-selection.webp · Selected, not uploaded yet'),
  ).toBeVisible();
  await expect(page.getByLabel('Image alternative text')).toHaveValue(
    'Image retained after file picker',
  );
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
  suspended = true;
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(
    page.getByRole('heading', { name: 'Seller access suspended' }),
  ).toBeVisible();
  await expect(input).toHaveCount(0);
  expect(await original?.evaluate((node) => node.isConnected)).toBe(false);
});
async function install(page: Page, fixture = new SellerCatalogueFixture()) {
  await page.route(/\/api\/v1\/seller\/products(?:\/|\?|$)/, async (route) => {
    const request = route.request();
    if (
      request.method() === 'GET' &&
      /\/images\//.test(new URL(request.url()).pathname)
    ) {
      fixture.requests.push({
        method: request.method(),
        url: request.url(),
        headers: new Headers(request.headers()),
        body: undefined,
      });
      return route.fulfill({
        body: Buffer.from(imageBase64, 'base64'),
        contentType: 'image/webp',
      });
    }
    const body: unknown =
      request.method() === 'GET'
        ? undefined
        : request.headers()['content-type']?.startsWith('image/')
          ? request.postDataBuffer()
          : request.postDataJSON();
    const reply = fixture.handle(
      request.method(),
      request.url(),
      new Headers(request.headers()),
      body,
    );
    return reply.status === 204
      ? route.fulfill({ status: 204 })
      : route.fulfill({ status: reply.status, json: reply.json });
  });
  return fixture;
}
async function fillProduct(page: Page) {
  await page.getByLabel('Product name').fill('Synthetic ceramic mug');
  await page
    .getByLabel('Description', { exact: true })
    .fill('A synthetic test product for everyday use.');
  await page
    .getByLabel('Category', { exact: true })
    .selectOption(sellerProduct.categoryId);
  await page.getByLabel('Brand', { exact: true }).fill('Example');
  await page.getByLabel('Colour', { exact: true }).fill('Forest green');
  await page.getByLabel('Size description').fill('350 ml');
  await page.getByLabel('Price in NGN').fill('25000.01');
}
test('seller can create, edit, upload, restock and remove images without publishing or deleting the product', async ({
  page,
}, info) => {
  const fixture = await install(page);
  await openPath(page, '/seller/products');
  await expect(
    page.getByRole('heading', { name: 'Your products' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Add product', exact: true }).click();
  await page.getByRole('button', { name: 'Create draft product' }).click();
  await expect(page.getByLabel('Product name')).toBeFocused();
  await fillProduct(page);
  await page.screenshot({
    path: info.outputPath('seller-add-product.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Create draft product' }).click();
  await expect(page).toHaveURL(
    /\/seller\/products\/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb\/edit$/,
  );
  await expect(page.getByLabel('Product name')).toHaveValue(
    'Synthetic ceramic mug',
  );
  await page.getByLabel('Product name').fill('Updated synthetic ceramic mug');
  await page.getByRole('button', { name: 'Save product changes' }).click();
  await expect(page.getByRole('status')).toContainText('Change saved.');
  // Version changes remount the upload form. File injection must wait for the
  // refreshed form just as a user must wait for the file chooser to be enabled.
  await expect(page.getByText('Version 2', { exact: false })).toBeVisible();
  const imageInput = page.getByLabel('Product image file');
  await expect(imageInput).toBeEnabled();
  await imageInput.setInputFiles({
    name: 'synthetic.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from(imageBase64, 'base64'),
  });
  const selectedPreview = page.getByRole('img', {
    name: 'Selected image preview',
  });
  await expect(selectedPreview).toBeVisible();
  await expect
    .poll(() =>
      selectedPreview.evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(1);
  await expect(
    page.getByText('Selected, not uploaded yet', { exact: false }),
  ).toBeVisible();
  await page
    .getByLabel('Image alternative text')
    .fill('Synthetic mug on white');
  await page.getByRole('button', { name: 'Upload image', exact: true }).click();
  const preview = page.getByRole('img', { name: 'Synthetic mug on white' });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1);
  await page.getByLabel('Quantity adjustment').fill('7');
  await page.getByRole('button', { name: 'Review adjustment' }).click();
  await expect(
    page.getByRole('group', { name: 'Confirm stock adjustment' }),
  ).toContainText('to 7');
  await page.getByRole('button', { name: 'Confirm stock adjustment' }).click();
  await expect(page.getByRole('status')).toContainText('Change saved.');
  await page
    .getByRole('button', { name: 'Remove image: Synthetic mug on white' })
    .click();
  await page.getByRole('button', { name: 'Keep image' }).click();
  expect(fixture.requests.filter((r) => r.method === 'DELETE')).toHaveLength(0);
  await page
    .getByRole('button', { name: 'Remove image: Synthetic mug on white' })
    .click();
  await page.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(preview).toHaveCount(0);
  expect(fixture.products.at(-1)).toMatchObject({
    stock: 7,
    published: false,
    images: [],
  });
  const create = fixture.requests.find(
    (r) => r.method === 'POST' && new URL(r.url).pathname.endsWith('/products'),
  );
  expect(create?.body).toMatchObject({ priceMinor: 2500001 });
  const imageWrite = fixture.requests.find(
    (r) => r.method === 'POST' && new URL(r.url).pathname.endsWith('/images'),
  );
  expect(imageWrite?.headers.get('content-type')).toBe('image/webp');
  expect(imageWrite?.url).not.toContain('synthetic.webp');
  await expect(
    page.getByRole('button', { name: /publish|delete product/i }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test('inventory filters, cursor navigation and mobile layout use server-owned quantities', async ({
  page,
}, info) => {
  const fixture = await install(page);
  fixture.products.push({
    ...structuredClone(sellerProduct),
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Synthetic low-stock item',
    stock: 1,
    published: false,
  });
  fixture.nextCursor = fixture.products.at(-1)!.id;
  await openPath(page, '/seller/inventory');
  await expect(
    page.getByRole('heading', { name: 'Inventory levels' }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('seller-inventory.png'),
    fullPage: true,
  });
  await page.getByLabel('Low stock only').check();
  await expect(page.getByLabel('Low stock only')).toBeChecked();
  await expect(page).toHaveURL(/lowStock=true/);
  await expect(
    page.getByRole('link', { name: sellerProduct.name, exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Synthetic low-stock item', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(
    page.getByRole('heading', { name: 'No low-stock products on this page' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'First page', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Synthetic low-stock item', exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test('lost creation and stock responses replay the exact request without duplicating changes', async ({
  page,
}) => {
  const fixture = await install(page);
  fixture.loseNext = 'create';
  await openPath(page, '/seller/products/new');
  await fillProduct(page);
  await page.getByRole('button', { name: 'Create draft product' }).click();
  await expect(page.getByLabel('Product name')).toBeDisabled();
  await page
    .getByRole('button', { name: 'Retry same product creation' })
    .click();
  await expect(page.getByLabel('Product name')).toHaveValue(
    'Synthetic ceramic mug',
  );
  await expect(
    page.getByRole('button', { name: 'Save product changes' }),
  ).toBeEnabled();
  fixture.loseNext = 'stock';
  await page.getByLabel('Quantity adjustment').fill('4');
  await page.getByRole('button', { name: 'Review adjustment' }).click();
  await page.getByRole('button', { name: 'Confirm stock adjustment' }).click();
  await page
    .getByRole('button', { name: 'Retry same stock adjustment' })
    .click();
  await expect(page.getByRole('status')).toContainText('Change saved.');
  const creates = fixture.requests.filter((r) => r.method === 'POST'),
    stocks = fixture.requests.filter((r) => r.method === 'PATCH');
  expect(creates).toHaveLength(2);
  expect(stocks).toHaveLength(2);
  for (const pair of [creates, stocks]) {
    expect(pair[0]?.body).toEqual(pair[1]?.body);
    expect(pair[0]?.headers.get('Idempotency-Key')).toBe(
      pair[1]?.headers.get('Idempotency-Key'),
    );
  }
  expect(fixture.products.at(-1)?.stock).toBe(4);
  expect(fixture.products).toHaveLength(2);
});
test('stale edits and uncertain uploads require a fresh review instead of blind retry', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, editPath);
  await expect(page.getByLabel('Product name')).toHaveValue(sellerProduct.name);
  fixture.products[0]!.version++;
  fixture.products[0]!.name = 'Changed by another session';
  await page.getByRole('button', { name: 'Save product changes' }).click();
  await expect(page.getByRole('alert')).toContainText('changed elsewhere');
  await expect(
    page.getByRole('button', { name: 'Save product changes' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Refresh product' }).click();
  await expect(page.getByLabel('Product name')).toHaveValue(
    'Changed by another session',
  );
  await expect(
    page.getByRole('button', { name: 'Upload image', exact: true }),
  ).toBeEnabled();
  fixture.loseNext = 'upload';
  await page.getByLabel('Product image file').setInputFiles({
    name: 'synthetic.png',
    mimeType: 'image/png',
    buffer: Buffer.from('synthetic'),
  });
  await page.getByLabel('Image alternative text').fill('Recovered upload');
  await page.getByRole('button', { name: 'Upload image', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Further changes are locked',
  );
  await page.getByRole('button', { name: 'Refresh product' }).click();
  await expect(
    page.getByRole('img', { name: 'Recovered upload' }),
  ).toBeVisible();
  expect(fixture.requests.filter((r) => r.method === 'POST')).toHaveLength(1);
});
test('private ownership failures, revoked approval and file validation expose no unauthorized product data', async ({
  page,
}) => {
  const fixture = await install(page);
  await openPath(page, editPath);
  await page.getByLabel('Product image file').setInputFiles({
    name: 'unsafe.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg/>'),
  });
  await page.getByLabel('Image alternative text').fill('Rejected file');
  await page.getByRole('button', { name: 'Upload image', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Choose a JPEG, PNG or WebP image.',
  );
  expect(fixture.requests.some((r) => r.method === 'POST')).toBe(false);
  fixture.products[0]!.sellerId = '99999999-9999-4999-8999-999999999999';
  await page.getByRole('button', { name: 'Refresh product' }).click();
  await expect(
    page.getByRole('button', { name: 'Retry loading' }),
  ).toBeVisible();
  await expect(page.getByLabel('Product name')).toHaveCount(0);
  fixture.approved = false;
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Seller approval is required',
  );
});
test('private image previews are protected and product forms fit 320px', async ({
  page,
}, info) => {
  const fixture = await install(page);
  fixture.products[0]!.images = [{ ...syntheticImage }];
  await openPath(page, editPath);
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue(
    sellerProduct.categoryId,
  );
  await expect(
    page.getByRole('img', { name: syntheticImage.alt }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath('seller-edit-product.png'),
    fullPage: true,
  });
  const media = fixture.requests.find((r) => /\/images\//.test(r.url));
  expect(media?.headers.has('authorization')).toBe(true);
  expect(media?.url).not.toMatch(/token|Bearer/);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
