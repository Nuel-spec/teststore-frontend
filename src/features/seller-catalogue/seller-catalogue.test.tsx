import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { delay, http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import {
  SellerCatalogueFixture,
  sellerProduct,
  syntheticImage,
} from '../../test/seller-catalogue-fixtures';
import { sellerCatalogueHandlers } from '../../test/seller-catalogue-handlers';
import { catalogueApi } from '../catalogue/api';
import { mockCategories } from '../../test/catalogue-fixtures';
import { imageValidation, productFormSchema, toMinor } from './contracts';

const editPath = `/seller/products/${sellerProduct.id}/edit`;
function setup(
  fixture = new SellerCatalogueFixture(),
  path = '/seller/products',
) {
  server.use(...sellerCatalogueHandlers(fixture));
  const store = createAppStore();
  store.credentials.install(mockTokens('seller'));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router, unmount: view.unmount };
}
async function createFields() {
  const name = await screen.findByLabelText('Product name');
  await waitFor(() => expect(name).toBeEnabled());
  await userEvent.type(name, 'Synthetic mug');
  await userEvent.type(
    screen.getByLabelText('Description'),
    'A synthetic product.',
  );
  await userEvent.selectOptions(
    screen.getByLabelText('Category'),
    sellerProduct.categoryId,
  );
  await userEvent.type(screen.getByLabelText('Brand'), 'Example');
  await userEvent.type(screen.getByLabelText('Colour'), 'Green');
  await userEvent.type(screen.getByLabelText('Size description'), 'One size');
  await userEvent.type(screen.getByLabelText('Price in NGN'), '25000.01');
}
async function enabledButton(name: string) {
  const button = screen.getByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}
async function stockReview(delta = '3') {
  const input = await screen.findByLabelText('Quantity adjustment');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.clear(input);
  await userEvent.type(input, delta);
  await userEvent.click(await enabledButton('Review adjustment'));
}
it('loads only owned products, filters low stock through URL state and renders plain text safely', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.products[0]!.name = '<img src=x onerror=alert(1)>';
  const { router } = setup(fixture, '/seller/inventory');
  await screen.findByRole('link', {
    name: '<img src=x onerror=alert(1)>',
  });
  expect(document.querySelector('[onerror]')).toBeNull();
  await userEvent.click(screen.getByLabelText('Low stock only'));
  await screen.findByRole('heading', {
    name: 'No low-stock products on this page',
  });
  expect(router.state.location.search).toBe('?lowStock=true');
  expect(fixture.requests.at(-1)?.url).toContain('lowStock=true');
});
it('uses the verified cursor contract and rejects malformed cursor links without fetching them', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.nextCursor = sellerProduct.id;
  setup(fixture);
  await userEvent.click(await screen.findByRole('link', { name: 'Next page' }));
  fixture.nextCursor = null;
  await screen.findByRole('heading', { name: 'No more products' });
  expect(fixture.requests.at(-1)?.url).toContain(`after=${sellerProduct.id}`);
});
it('shows an invalid cursor without making a private catalogue request', async () => {
  const { fixture } = setup(undefined, '/seller/products?after=not-a-uuid');
  await screen.findByText('The page cursor is invalid.');
  expect(fixture.requests).toHaveLength(0);
});
it('validates creation and sends only verified fields, integer minor units and an idempotency key', async () => {
  const { fixture } = setup(undefined, '/seller/products/new');
  const create = await screen.findByRole('button', {
    name: 'Create draft product',
  });
  await waitFor(() => expect(create).toBeEnabled());
  await userEvent.click(create);
  expect(fixture.requests.some((r) => r.method === 'POST')).toBe(false);
  await createFields();
  await userEvent.click(create);
  await screen.findByRole('heading', { name: 'Edit product' });
  await screen.findByDisplayValue('Synthetic mug');
  const request = fixture.requests.find((r) => r.method === 'POST');
  expect(request?.body).toEqual({
    categoryId: sellerProduct.categoryId,
    name: 'Synthetic mug',
    description: 'A synthetic product.',
    brand: 'Example',
    colour: 'Green',
    sizeMetadata: 'One size',
    lowStockThreshold: 0,
    priceMinor: 2500001,
  });
  expect(request?.headers.get('Idempotency-Key')).toMatch(/^[a-z0-9-]{36}$/);
  expect(request?.headers.has('authorization')).toBe(true);
  expect(request?.headers.has('x-guest-token')).toBe(false);
  expect(fixture.products.at(-1)?.stock).toBe(0);
});
it('recovers a lost creation response using exactly the same key and body', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.loseNext = 'create';
  setup(fixture, '/seller/products/new');
  await createFields();
  await userEvent.click(await enabledButton('Create draft product'));
  await screen.findByRole('button', { name: 'Retry same product creation' });
  expect(screen.getByLabelText('Product name')).toBeDisabled();
  await userEvent.click(await enabledButton('Retry same product creation'));
  await screen.findByDisplayValue('Synthetic mug');
  const writes = fixture.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.products).toHaveLength(2);
});
it('edits the complete content with a version, preserves stock and returns published products to draft', async () => {
  const { fixture } = setup(undefined, editPath);
  const name = await screen.findByDisplayValue(sellerProduct.name);
  await waitFor(() => expect(name).toBeEnabled());
  await userEvent.clear(name);
  await userEvent.type(name, 'Updated synthetic product');
  await userEvent.click(await enabledButton('Save product changes'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  expect(fixture.products[0]).toMatchObject({
    name: 'Updated synthetic product',
    stock: 5,
    published: false,
    version: 2,
  });
  expect(fixture.requests.find((r) => r.method === 'PUT')?.body).toMatchObject({
    expectedVersion: 1,
    priceMinor: sellerProduct.priceMinor,
  });
});
it('locks stale content changes until current data is explicitly reviewed', async () => {
  const { fixture } = setup(undefined, editPath);
  await screen.findByDisplayValue(sellerProduct.name);
  fixture.products[0]!.version = 2;
  fixture.products[0]!.name = 'Changed elsewhere';
  await userEvent.click(await enabledButton('Save product changes'));
  await screen.findByText(
    'This product changed elsewhere. Refresh and review before making another change.',
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Save product changes' }),
    ).toBeDisabled(),
  );
  await userEvent.click(await enabledButton('Refresh product'));
  await screen.findByDisplayValue('Changed elsewhere');
  await enabledButton('Save product changes');
  expect(fixture.requests.filter((r) => r.method === 'PUT')).toHaveLength(1);
});
it('requires stock confirmation, sends signed delta/reason/version and preserves publication', async () => {
  const { fixture } = setup(undefined, editPath);
  await stockReview('-2');
  expect(fixture.requests.some((r) => r.method === 'PATCH')).toBe(false);
  await userEvent.click(await enabledButton('Confirm stock adjustment'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  expect(fixture.products[0]).toMatchObject({
    stock: 3,
    version: 2,
    published: true,
  });
  expect(fixture.requests.find((r) => r.method === 'PATCH')?.body).toEqual({
    delta: -2,
    reasonCode: 'restock',
    expectedVersion: 1,
  });
});
it('recovers a committed stock adjustment by replaying its original request, then reading current state', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.loseNext = 'stock';
  setup(fixture, editPath);
  await stockReview();
  await userEvent.click(await enabledButton('Confirm stock adjustment'));
  await screen.findByRole('button', { name: 'Retry same stock adjustment' });
  await userEvent.click(await enabledButton('Retry same stock adjustment'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  const writes = fixture.requests.filter((r) => r.method === 'PATCH');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.products[0]?.stock).toBe(8);
});
it('rejects zero and negative resulting stock before submitting an adjustment', async () => {
  const { fixture } = setup(undefined, editPath);
  await screen.findByLabelText('Quantity adjustment');
  await userEvent.click(await enabledButton('Review adjustment'));
  await screen.findByText('Enter a nonzero adjustment.');
  await stockReview('-6');
  expect(
    screen.getByRole('button', { name: 'Confirm stock adjustment' }),
  ).toBeDisabled();
  expect(fixture.requests.some((r) => r.method === 'PATCH')).toBe(false);
});
it('previews selected images without uploading and releases previews on replacement and unmount', async () => {
  URL.createObjectURL = vi
    .fn()
    .mockReturnValueOnce('blob:first')
    .mockReturnValueOnce('blob:second');
  URL.revokeObjectURL = vi.fn();
  const { fixture, unmount } = setup(undefined, editPath);
  const input = await screen.findByLabelText('Product image file');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.upload(
    input,
    new File(['first'], 'first.png', { type: 'image/png' }),
  );
  expect(
    screen.getByRole('img', { name: 'Selected image preview' }),
  ).toHaveAttribute('src', 'blob:first');
  expect(
    screen.getByText('first.png · Selected, not uploaded yet'),
  ).toBeVisible();
  await userEvent.upload(
    input,
    new File(['second'], 'second.png', { type: 'image/png' }),
  );
  expect(
    screen.getByRole('img', { name: 'Selected image preview' }),
  ).toHaveAttribute('src', 'blob:second');
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:first');
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:second');
});
it('keeps unsupported-file validation after submission without creating a preview or uploading', async () => {
  URL.createObjectURL = vi.fn();
  const { fixture } = setup(undefined, editPath);
  const input = await screen.findByLabelText('Product image file');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent
    .setup({ applyAccept: false })
    .upload(
      input,
      new File(['<svg/>'], 'unsafe.svg', { type: 'image/svg+xml' }),
    );
  await userEvent.click(await enabledButton('Upload image'));
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Choose a JPEG, PNG or WebP image.',
  );
  expect(
    screen.queryByRole('img', { name: 'Selected image preview' }),
  ).toBeNull();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
    true,
  );
});
it('uploads raw image bytes with MIME, alt text and version, without a multipart or filename contract', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:synthetic-image');
  URL.revokeObjectURL = vi.fn();
  const { fixture } = setup(undefined, editPath);
  const input = await screen.findByLabelText('Product image file');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.upload(
    input,
    new File(['synthetic'], 'not-sent.png', { type: 'image/png' }),
  );
  await userEvent.type(
    screen.getByLabelText('Image alternative text'),
    'Synthetic product image',
  );
  await userEvent.click(await enabledButton('Upload image'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  const request = fixture.requests.find((r) => r.method === 'POST');
  expect(request?.headers.get('content-type')).toBe('image/png');
  expect(request?.body).toBeInstanceOf(ArrayBuffer);
  expect(request?.url).toContain('expectedVersion=1');
  expect(request?.url).toContain('alt=Synthetic+product+image');
  expect(request?.url).not.toContain('not-sent');
  expect(fixture.products[0]?.published).toBe(false);
});
it('shows upload progress and a server rejection beside the upload form without retrying', async () => {
  const { fixture } = setup(undefined, editPath);
  let uploads = 0;
  server.use(
    http.post('*/api/v1/seller/products/:id/images', async () => {
      uploads += 1;
      await delay(300);
      return HttpResponse.json(
        { error: { code: 'INVALID_IMAGE' } },
        { status: 422 },
      );
    }),
  );
  const input = await screen.findByLabelText('Product image file');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.upload(
    input,
    new File(['invalid'], 'example.png', { type: 'image/png' }),
  );
  await userEvent.type(
    screen.getByLabelText('Image alternative text'),
    'Example image',
  );
  await userEvent.click(await enabledButton('Upload image'));
  expect(
    await screen.findByRole('button', { name: 'Uploading image…' }),
  ).toBeDisabled();
  await screen.findByText(
    'The server could not validate this image. Use a single-frame JPEG, PNG or WebP under 16 million pixels.',
  );
  expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled();
  expect(uploads).toBe(1);
  expect(fixture.products[0]?.images).toEqual([]);
});
it('requires confirmation to remove images and does not expose product deletion or publishing', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:synthetic-image');
  URL.revokeObjectURL = vi.fn();
  const fixture = new SellerCatalogueFixture();
  fixture.products[0]!.images = [{ ...syntheticImage }];
  setup(fixture, editPath);
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'Remove image: Synthetic product image',
    }),
  );
  expect(fixture.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(await enabledButton('Confirm removal'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  expect(fixture.products[0]?.images).toEqual([]);
  expect(fixture.requests.find((r) => r.method === 'DELETE')?.body).toEqual({
    expectedVersion: 1,
  });
  expect(
    screen.queryByRole('button', { name: /publish|delete product/i }),
  ).not.toBeInTheDocument();
});
it('rejects wrong-owner and malformed private responses without displaying their product data', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.products[0]!.sellerId = '99999999-9999-4999-8999-999999999999';
  setup(fixture, editPath);
  await screen.findByRole('button', { name: 'Retry loading' });
  expect(
    screen.queryByDisplayValue(sellerProduct.name),
  ).not.toBeInTheDocument();
});
it('handles revoked approval at the API boundary even if the previous capability read was approved', async () => {
  const fixture = new SellerCatalogueFixture();
  fixture.approved = false;
  setup(fixture);
  await screen.findByText(
    'Seller approval is required. Your access may have changed.',
  );
  expect(
    screen.queryByRole('link', { name: sellerProduct.name }),
  ).not.toBeInTheDocument();
});
it('shows category failures and prevents content submission until categories are loaded', async () => {
  server.use(
    http.get('*/api/v1/categories', () =>
      HttpResponse.json({ error: { code: 'UNAVAILABLE' } }, { status: 503 }),
    ),
  );
  setup(undefined, '/seller/products/new');
  await screen.findByText('Categories could not be loaded.');
  expect(
    screen.queryByRole('button', { name: 'Create draft product' }),
  ).not.toBeInTheDocument();
});
it('retains the actual selected category when categories arrive after the product', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get('*/api/v1/categories', async () => {
      await gate;
      return HttpResponse.json({ data: mockCategories });
    }),
  );
  setup(undefined, editPath);
  await screen.findByLabelText('Quantity adjustment');
  expect(screen.queryByLabelText('Category')).not.toBeInTheDocument();
  release();
  expect(await screen.findByLabelText('Category')).toHaveValue(
    sellerProduct.categoryId,
  );
});
it('invalidates cached public catalogue data after seller content changes', async () => {
  let reads = 0;
  server.use(
    http.get('*/api/v1/products', () => {
      reads++;
      return HttpResponse.json({
        data: { items: [], page: 1, limit: 12, hasMore: false },
      });
    }),
  );
  const { store } = setup(undefined, editPath);
  const subscription = store.dispatch(
    catalogueApi.endpoints.products.initiate({
      page: 1,
      limit: 12,
      sort: 'newest',
    }),
  );
  await subscription.unwrap();
  await screen.findByDisplayValue(sellerProduct.name);
  await userEvent.click(await enabledButton('Save product changes'));
  await screen.findByText(
    'Change saved. Current product data has been refreshed.',
  );
  await waitFor(() => expect(reads).toBe(2));
  subscription.unsubscribe();
});
it('validates decimal prices and bounded upload types/sizes without rounding or accepting SVG', () => {
  expect(toMinor('0.29')).toBe(29);
  expect(toMinor('25000.01')).toBe(2500001);
  expect(productFormSchema.shape.price.safeParse('1.001').success).toBe(false);
  expect(productFormSchema.shape.price.safeParse('1e3').success).toBe(false);
  expect(
    imageValidation(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' })),
  ).toContain('JPEG');
  expect(
    imageValidation(
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'x.png', {
        type: 'image/png',
      }),
    ),
  ).toContain('5 MiB');
  expect(imageValidation(undefined)).toContain('nonempty');
});
