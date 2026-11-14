import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import { orderId, orderToken } from '../../test/checkout-fixtures';
import { CustomerServiceFixture } from '../../test/customer-service-fixtures';
import { customerServiceHandlers } from '../../test/customer-service-handlers';

function setup(path = `/orders/${orderId}`, guest = false) {
  const fixture = new CustomerServiceFixture();
  server.use(...customerServiceHandlers(fixture));
  const store = createAppStore();
  if (guest) store.credentials.checkout.installGuest(orderId, orderToken);
  else store.credentials.install(mockTokens());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router };
}
it('loads an owned order with server fulfilment, actual items and protected labeled receipt', async () => {
  setup();
  await screen.findByRole('heading', { name: 'In progress' });
  await screen.findByText('Synthetic company estimate');
  expect(
    screen.getByRole('link', { name: 'Chat with support' }),
  ).toHaveAttribute('href', '/support');
  await userEvent.click(screen.getByRole('button', { name: 'View receipt' }));
  await screen.findByRole('link', { name: 'Download JSON receipt' });
  expect(screen.getByText(/FAKE receipt/)).toBeInTheDocument();
});
it('tracks a guest order exclusively through its in-memory order token', async () => {
  const { fixture, store } = setup(`/orders/${orderId}?guest=1`, true);
  await screen.findByRole('heading', { name: 'In progress' });
  const request = fixture.requests.find((item) =>
    item.url.endsWith('/fulfilment'),
  );
  expect(request?.headers.get('x-order-token')).toBe(orderToken);
  expect(request?.headers.has('authorization')).toBe(false);
  expect(request?.headers.has('x-guest-token')).toBe(false);
  expect(JSON.stringify(store.getState())).not.toContain(orderToken);
});
it('shows tracking failure separately from verified payment and allows retry', async () => {
  setup();
  server.use(
    http.get('*/api/v1/orders/:id/fulfilment', () =>
      HttpResponse.json({ error: { code: 'NOT_FOUND' } }, { status: 404 }),
    ),
  );
  await screen.findByText(/Fulfilment details could not be loaded/);
  expect(
    screen.getByRole('button', { name: 'Retry tracking' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'View receipt' }),
  ).toBeInTheDocument();
});
it('validates order lookup and makes the missing history endpoint explicit', async () => {
  const { fixture, router } = setup('/orders');
  await screen.findByText(/Full order history is not available yet/);
  await userEvent.type(screen.getByLabelText('Order ID'), 'not-an-order');
  await userEvent.click(screen.getByRole('button', { name: 'View order' }));
  await screen.findByText(/Enter the order UUID/);
  expect(fixture.requests).toHaveLength(0);
  await userEvent.clear(screen.getByLabelText('Order ID'));
  await userEvent.type(screen.getByLabelText('Order ID'), orderId);
  await userEvent.click(screen.getByRole('button', { name: 'View order' }));
  await screen.findByRole('heading', { name: 'In progress' });
  expect(router.state.location.pathname).toBe(`/orders/${orderId}`);
});
it('does not fetch fulfilment or show private details after an order ownership denial', async () => {
  const { fixture } = setup();
  server.use(
    http.get('*/api/v1/orders/:id', () =>
      HttpResponse.json({ error: { code: 'NOT_FOUND' } }, { status: 404 }),
    ),
  );
  await screen.findByText(/This checkout could not be found/);
  expect(
    fixture.requests.some((item) => item.url.endsWith('/fulfilment')),
  ).toBe(false);
  expect(
    screen.queryByText('Synthetic company estimate'),
  ).not.toBeInTheDocument();
});
