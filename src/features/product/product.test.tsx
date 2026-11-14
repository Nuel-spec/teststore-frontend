import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { mockProduct } from '../../test/catalogue-fixtures';
import { server } from '../../test/server';

function setup(id = mockProduct.id) {
  render(
    <Provider store={createAppStore()}>
      <RouterProvider
        router={createMemoryRouter(routes, {
          initialEntries: [`/products/${id}`],
        })}
      />
    </Provider>,
  );
}
it('renders verified product attributes and selects gallery images', async () => {
  server.use(
    http.get('*/api/v1/products/:id', () =>
      HttpResponse.json({
        data: {
          ...mockProduct,
          images: [
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', alt: 'First view' },
            { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', alt: 'Second view' },
          ],
        },
      }),
    ),
  );
  setup();
  await screen.findByRole('heading', { level: 1, name: mockProduct.name });
  expect(screen.getByText(mockProduct.description)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'View image 2' }));
  expect(screen.getByRole('img', { name: 'Second view' })).toHaveAttribute(
    'src',
    expect.stringContaining('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2'),
  );
  expect(screen.getByRole('button', { name: 'View image 2' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
it('disables purchase controls for out-of-stock products', async () => {
  server.use(
    http.get('*/api/v1/products/:id', () =>
      HttpResponse.json({ data: { ...mockProduct, stock: 0, images: [] } }),
    ),
  );
  setup();
  expect(
    await screen.findByRole('button', { name: 'Add to basket' }),
  ).toBeDisabled();
});
it('shows product unavailability for missing products and rejects malformed IDs locally', async () => {
  setup('not-a-uuid');
  expect(
    await screen.findByRole('heading', { name: 'Product unavailable' }),
  ).toBeInTheDocument();
});
it('handles backend 404 without a fake product fallback', async () => {
  server.use(
    http.get('*/api/v1/products/:id', () =>
      HttpResponse.json({ error: { code: 'NOT_FOUND' } }, { status: 404 }),
    ),
  );
  setup();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'no longer available',
  );
  expect(
    screen.queryByRole('button', { name: 'Add to basket' }),
  ).not.toBeInTheDocument();
});

it('rejects a quantity greater than displayed stock before opening a basket', async () => {
  let created = false;
  server.use(
    http.post('*/api/v1/baskets', () => {
      created = true;
      return HttpResponse.json({});
    }),
  );
  setup();
  const quantity = await screen.findByLabelText('Quantity to add');
  await userEvent.clear(quantity);
  await userEvent.type(quantity, '6');
  await userEvent.click(screen.getByRole('button', { name: 'Add to basket' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'within available stock',
  );
  expect(created).toBe(false);
});
