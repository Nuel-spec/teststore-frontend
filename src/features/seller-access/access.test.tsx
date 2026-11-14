import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createAppStore } from '../../app/store';
import { routes } from '../../app/router';
import { mockTokens } from '../../test/auth-fixtures';
import { server } from '../../test/server';

function renderSeller() {
  const store = createAppStore();
  store.credentials.install(mockTokens('customer'));
  const router = createMemoryRouter(routes, {
    initialEntries: ['/seller/products'],
  });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
}

it('opens the seller workspace for an approved seller with customer account role', async () => {
  renderSeller();
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Products' }),
  ).toBeInTheDocument();
});
it.each([
  ['pending', 'Seller approval pending'],
  ['suspended', 'Seller access suspended'],
  ['rejected', 'Seller application rejected'],
])('explains %s seller access', async (status, title) => {
  server.use(
    http.get('*/api/v1/sellers/me/capabilities', () =>
      HttpResponse.json({
        data: { sellerId: 'synthetic-seller', status, canSell: false },
      }),
    ),
  );
  renderSeller();
  expect(
    await screen.findByRole('heading', { name: title }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('navigation', { name: 'Seller navigation' }),
  ).not.toBeInTheDocument();
});
it('explains a missing seller application', async () => {
  server.use(
    http.get('*/api/v1/sellers/me/capabilities', () =>
      HttpResponse.json({ error: { code: 'NOT_FOUND' } }, { status: 404 }),
    ),
  );
  renderSeller();
  expect(
    await screen.findByRole('heading', { name: 'Seller account required' }),
  ).toBeInTheDocument();
});
it('fails closed on network failure and supports retry', async () => {
  server.use(
    http.get('*/api/v1/sellers/me/capabilities', () => HttpResponse.error()),
  );
  renderSeller();
  expect(
    await screen.findByRole('heading', {
      name: 'Could not check seller access',
    }),
  ).toBeInTheDocument();
  server.resetHandlers();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Products' }),
  ).toBeInTheDocument();
});
