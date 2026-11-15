import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import { StaffBusinessFixture } from '../../test/staff-business-fixtures';
import { staffBusinessHandlers } from '../../test/staff-business-handlers';
import { sellerProduct } from '../../test/seller-catalogue-fixtures';
import { catalogueApi } from '../catalogue/api';
const detail = `/admin/catalogue/${sellerProduct.id}/edit`;
function setup(
  fixture = new StaffBusinessFixture(),
  path = '/admin/catalogue',
) {
  URL.createObjectURL = vi.fn(() => 'blob:synthetic-admin-image');
  URL.revokeObjectURL = vi.fn();
  server.use(
    ...staffBusinessHandlers(fixture),
    http.get('*/api/v1/me', () => HttpResponse.json(mockUser('administrator'))),
  );
  const store = createAppStore();
  store.credentials.install(mockTokens('administrator'));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router };
}
async function enabled(name: string) {
  const b = await screen.findByRole('button', { name });
  await waitFor(() => expect(b).toBeEnabled());
  return b;
}
it('admin directory includes both company and seller products without seller capabilities', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.catalogue.products.push({
    ...structuredClone(sellerProduct),
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Synthetic seller catalogue entry',
  });
  let capabilities = 0;
  server.use(
    http.get('*/api/v1/sellers/me/capabilities', () => {
      capabilities++;
      return HttpResponse.json(
        { error: { code: 'NOT_FOUND' } },
        { status: 404 },
      );
    }),
  );
  setup(fixture);
  await screen.findByRole('link', { name: 'Synthetic seller catalogue entry' });
  expect(
    screen.getByRole('link', { name: sellerProduct.name }),
  ).toHaveAttribute('href', detail);
  expect(capabilities).toBe(0);
  expect(
    fixture.requests.every((r) =>
      new URL(r.url).pathname.startsWith('/api/v1/admin/products'),
    ),
  ).toBe(true);
});
it('creation produces only company-owned draft content with exact cents', async () => {
  const { fixture, router } = setup(undefined, '/admin/catalogue/new');
  await enabled('Create draft product');
  for (const [field, value] of Object.entries({
    'Product name': 'Synthetic company mug',
    Description: 'Company example.',
    Brand: 'Synthetic',
    Colour: 'Green',
    'Size description': 'One size',
    'Price in NGN': '25000.01',
  }))
    await userEvent.type(screen.getByLabelText(field), value);
  await userEvent.selectOptions(
    screen.getByLabelText('Category'),
    sellerProduct.categoryId,
  );
  await userEvent.click(await enabled('Create draft product'));
  await screen.findByRole('heading', { name: 'Administrator publication' });
  expect(router.state.location.pathname).toBe(
    '/admin/catalogue/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/edit',
  );
  expect(fixture.catalogue.products.at(-1)?.sellerId).toBeNull();
  expect(fixture.catalogue.products.at(-1)?.ownerType).toBe('company');
  const write = fixture.requests.find((r) => r.method === 'POST');
  expect(write?.body).toEqual(expect.objectContaining({ priceMinor: 2500001 }));
  expect(write?.body).not.toHaveProperty('sellerId');
});
it('publication requires separate confirmation and cancellation sends no PATCH', async () => {
  const { fixture } = setup(undefined, detail);
  await userEvent.click(await enabled('Review publication'));
  await screen.findByRole('group', { name: 'Confirm publication' });
  expect(fixture.requests.some((r) => r.method === 'PATCH')).toBe(false);
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel publication' }),
  );
  expect(fixture.catalogue.products[0]?.published).toBe(false);
  await userEvent.click(await enabled('Review publication'));
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm publication' }),
  );
  await screen.findByText(/Change saved/);
  expect(fixture.catalogue.products[0]?.published).toBe(true);
  expect(fixture.requests.find((r) => r.method === 'PATCH')?.body).toEqual({
    published: true,
    expectedVersion: 1,
  });
});
it('editing a published company product returns it to draft and keeps ownership', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.catalogue.products[0]!.published = true;
  setup(fixture, detail);
  await enabled('Save product changes');
  await userEvent.clear(screen.getByLabelText('Product name'));
  await userEvent.type(
    screen.getByLabelText('Product name'),
    'Updated company item',
  );
  await userEvent.click(await enabled('Save product changes'));
  await screen.findByText(/Change saved/);
  expect(fixture.catalogue.products[0]?.published).toBe(false);
  expect(fixture.catalogue.products[0]?.sellerId).toBeNull();
  expect(
    fixture.requests.find((r) => r.method === 'PUT')?.body,
  ).not.toHaveProperty('stock');
});
it('stale publication locks all changes until current readback', async () => {
  const { fixture } = setup(undefined, detail);
  await userEvent.click(await enabled('Review publication'));
  fixture.catalogue.products[0]!.version++;
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm publication' }),
  );
  await screen.findByText(/changed elsewhere/);
  expect(
    screen.getByRole('button', { name: 'Review publication' }),
  ).toBeDisabled();
  await userEvent.click(await enabled('Refresh product'));
  await screen.findByText(/Current product loaded/);
  expect(await enabled('Review publication')).toBeEnabled();
});
it('publishing without an image fails without fabricating visibility', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.catalogue.products[0]!.images = [];
  setup(fixture, detail);
  await userEvent.click(await enabled('Review publication'));
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm publication' }),
  );
  await screen.findByText(/Add at least one product image/);
  expect(fixture.catalogue.products[0]?.published).toBe(false);
});
it('administrator stock writes use the admin contract and saved request key', async () => {
  const { fixture } = setup(undefined, detail);
  const qty = await screen.findByLabelText('Quantity adjustment');
  await waitFor(() => expect(qty).toBeEnabled());
  await userEvent.type(qty, '3');
  await userEvent.click(await enabled('Review adjustment'));
  await userEvent.click(await enabled('Confirm stock adjustment'));
  await screen.findByText(/Change saved/);
  const write = fixture.requests.find((r) =>
    new URL(r.url).pathname.endsWith('/stock'),
  );
  expect(write?.headers.get('Idempotency-Key')).toMatch(
    /^[A-Za-z0-9_-]{8,80}$/,
  );
  expect(write?.body).toEqual({
    delta: 3,
    expectedVersion: 1,
    reasonCode: 'restock',
  });
});
it('invalid admin catalogue links do not load product records', async () => {
  const { fixture } = setup(undefined, '/admin/catalogue?after=');
  await screen.findByText('The page cursor is invalid.');
  expect(fixture.requests).toHaveLength(0);
});
it('category creation is confirmed, invalidates public category reads and deactivation removes active discovery', async () => {
  const { fixture, store } = setup(undefined, '/admin/categories');
  const initial = store.dispatch(catalogueApi.endpoints.categories.initiate());
  await initial.unwrap();
  const f = within(
    await screen.findByRole('form', { name: 'Create category' }),
  );
  await waitFor(() => expect(f.getByRole('button')).toBeEnabled());
  await userEvent.type(
    f.getByLabelText('Category name'),
    'Synthetic accessories',
  );
  await userEvent.type(
    f.getByLabelText('Category slug'),
    'synthetic-accessories',
  );
  await userEvent.click(
    f.getByLabelText('I reviewed category availability and affected products.'),
  );
  await userEvent.click(f.getByRole('button'));
  expect(fixture.categories).toHaveLength(2);
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm category' }),
  );
  await screen.findByText(/Category saved/);
  expect(
    (
      await store
        .dispatch(
          catalogueApi.endpoints.categories.initiate(undefined, {
            subscribe: false,
          }),
        )
        .unwrap()
    ).some((c) => c.slug === 'synthetic-accessories'),
  ).toBe(true);
  const edit = within(
    screen.getByRole('form', { name: 'Edit category Synthetic accessories' }),
  );
  await waitFor(() => expect(edit.getByRole('button')).toBeEnabled());
  await userEvent.click(edit.getByLabelText('Active category'));
  await userEvent.click(
    edit.getByLabelText(
      'I reviewed category availability and affected products.',
    ),
  );
  await userEvent.click(edit.getByRole('button'));
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm category' }),
  );
  await screen.findByText(/Category saved/);
  expect(
    screen.queryByRole('form', { name: 'Edit category Synthetic accessories' }),
  ).toBeNull();
  expect(screen.getByText(/Inactive/)).toBeVisible();
  initial.unsubscribe();
});
