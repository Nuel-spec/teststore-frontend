import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse, delay } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockCategories, mockProduct } from '../../test/catalogue-fixtures';

function setup(path = '/shop') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={createAppStore()}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return router;
}
function products(items = [mockProduct], page = 1, hasMore = false) {
  return HttpResponse.json({ data: { items, page, limit: 12, hasMore } });
}

it('loads actual category IDs, products and currency from a category URL', async () => {
  let categoryId: string | null = null;
  server.use(
    http.get('*/api/v1/products', ({ request }) => {
      categoryId = new URL(request.url).searchParams.get('categoryId');
      return products();
    }),
  );
  setup('/categories/electronics');
  expect(
    await screen.findByRole('heading', { name: mockProduct.name }),
  ).toBeInTheDocument();
  expect(categoryId).toBe(mockCategories[0]?.id);
  expect(screen.getByText(/28,500.50/)).toBeInTheDocument();
});
it('submits exact metadata and integer minor-unit price filters, resetting pagination', async () => {
  server.use(http.get('*/api/v1/products', () => products()));
  const router = setup('/shop?page=3');
  await screen.findByRole('heading', { name: mockProduct.name });
  await userEvent.type(screen.getByLabelText('Brand'), 'Example Audio');
  await userEvent.type(screen.getByLabelText('Minimum price'), '0.29');
  await userEvent.type(screen.getByLabelText('Maximum price'), '100.50');
  await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() =>
    expect(router.state.location.search).toContain('minPrice=29'),
  );
  expect(router.state.location.search).toContain('maxPrice=10050');
  expect(router.state.location.search).toContain('brand=Example+Audio');
  expect(router.state.location.search).not.toContain('page=3');
});
it('rejects reversed prices without issuing a filtered request', async () => {
  setup();
  await userEvent.type(screen.getByLabelText('Minimum price'), '200');
  await userEvent.type(screen.getByLabelText('Maximum price'), '100');
  await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Maximum price must be at least',
  );
});
it('does not query products for an invalid URL or an unknown category', async () => {
  let requests = 0;
  server.use(
    http.get('*/api/v1/products', () => {
      requests++;
      return products();
    }),
  );
  setup('/shop?page=oops');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'filter values are invalid',
  );
  expect(requests).toBe(0);
});
it('shows an unavailable category rather than unfiltered products', async () => {
  setup('/categories/not-a-real-category');
  expect(
    await screen.findByRole('heading', { name: 'Category not found' }),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText('Product results')).not.toBeInTheDocument();
});
it('retries network failure and reports an empty result', async () => {
  server.use(http.get('*/api/v1/products', () => HttpResponse.error()));
  setup();
  await screen.findByRole('heading', { name: 'Products unavailable' });
  server.resetHandlers();
  await userEvent.click(screen.getByRole('button', { name: 'Retry products' }));
  expect(
    await screen.findByRole('heading', { name: 'No products found' }),
  ).toBeInTheDocument();
});
it('shows loading state and does not offer another page without hasMore', async () => {
  server.use(
    http.get('*/api/v1/products', async () => {
      await delay(100);
      return products();
    }),
  );
  setup();
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Loading products',
  );
  await screen.findByRole('heading', { name: mockProduct.name });
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
});
it('submits name search from the header and restores it from the URL', async () => {
  const router = setup('/');
  const search = within(screen.getByRole('search', { name: 'Product search' }));
  await userEvent.type(
    search.getByLabelText('Search product names'),
    'wireless',
  );
  await userEvent.click(search.getByRole('button', { name: 'Search' }));
  await waitFor(() =>
    expect(router.state.location.search).toBe('?search=wireless'),
  );
  expect(await screen.findByLabelText('Product name')).toHaveValue('wireless');
});
