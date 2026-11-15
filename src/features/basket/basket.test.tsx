import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import { mockProduct } from '../../test/catalogue-fixtures';
import {
  BasketFixture,
  guestBasketId,
  guestToken,
} from '../../test/basket-fixtures';
import { basketHandlers } from '../../test/basket-handlers';
import { basketApi } from './api';
import type { AppStore } from '../../app/store';

function setup(
  fixture: BasketFixture,
  path = `/products/${mockProduct.id}`,
  store: AppStore = createAppStore(),
) {
  server.use(...basketHandlers(fixture));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router };
}
async function add() {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add to basket' }),
  );
  await screen.findByText(/Added to your basket/);
}
function seed(fixture: BasketFixture) {
  fixture.guest.items = [
    {
      productId: mockProduct.id,
      quantity: 1,
      name: mockProduct.name,
      acknowledgedPriceMinor: mockProduct.priceMinor,
      currentPriceMinor: mockProduct.priceMinor,
      available: true,
      priceChanged: false,
    },
  ];
  fixture.guest.itemsSubtotalMinor = mockProduct.priceMinor;
  fixture.guest.canQuote = true;
  const store = createAppStore();
  store.credentials.basket.installGuest(guestBasketId, guestToken);
  return store;
}

it('adds, updates and removes a real guest-basket item without storing the guest secret in Redux', async () => {
  const fixture = new BasketFixture();
  const { store } = setup(fixture);
  await add();
  await userEvent.click(screen.getByRole('link', { name: 'View basket' }));
  const quantity = await screen.findByLabelText(
    `Quantity for ${mockProduct.name}`,
  );
  await userEvent.clear(quantity);
  await userEvent.type(quantity, '2');
  await userEvent.click(
    screen.getByRole('button', { name: 'Update quantity' }),
  );
  await waitFor(() => expect(fixture.guest.items[0]?.quantity).toBe(2));
  expect(
    await screen.findByRole('link', { name: 'Basket (2)' }),
  ).toBeInTheDocument();
  expect(fixture.creates).toBe(1);
  expect(JSON.stringify(store.getState())).not.toContain(guestToken);
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  await userEvent.click(
    screen.getByRole('button', { name: `Remove ${mockProduct.name}` }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Your basket is empty' }),
  ).toBeInTheDocument();
});

it('retries an uncertain write with the same body and key without adding twice', async () => {
  const fixture = new BasketFixture();
  setup(fixture);
  let lost = true;
  server.use(
    http.post('*/api/v1/baskets/items', async ({ request }) => {
      const body: unknown = await request.json();
      const reply = fixture.handle(
        request.method,
        new URL(request.url).pathname,
        request.headers,
        body,
      );
      if (lost) {
        lost = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(reply.json, { status: reply.status });
    }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add to basket' }),
  );
  await screen.findByRole('button', { name: 'Retry same change' });
  expect(screen.getByRole('button', { name: 'Add to basket' })).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same change' }),
  );
  await screen.findByText(/Added to your basket/);
  const writes = fixture.requests.filter((value) =>
    value.path.endsWith('/items'),
  );
  expect(writes).toHaveLength(2);
  expect(writes[0]?.key).toBe(writes[1]?.key);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(fixture.guest.version).toBe(2);
  expect(fixture.guest.items[0]?.quantity).toBe(1);
});

it('requires price review after a conflict instead of automatically acknowledging it', async () => {
  const fixture = new BasketFixture();
  setup(fixture);
  let price = mockProduct.priceMinor;
  server.use(
    http.get('*/api/v1/products/:id', () =>
      HttpResponse.json({
        data: { ...mockProduct, priceMinor: price, images: [] },
      }),
    ),
    http.post('*/api/v1/baskets/items', () => {
      price += 100;
      return HttpResponse.json(
        { error: { code: 'PRICE_CHANGED' } },
        { status: 409 },
      );
    }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add to basket' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('price changed');
  expect(fixture.guest.items).toHaveLength(0);
  expect(
    screen.queryByRole('button', { name: 'Retry same change' }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Add to basket' })).toBeEnabled(),
  );
});

it('accepts a changed price only on explicit confirmation and permits a reduced quantity', async () => {
  const fixture = new BasketFixture();
  const store = seed(fixture);
  if (fixture.guest.items[0]) {
    fixture.guest.items[0].priceChanged = true;
    fixture.guest.items[0].currentPriceMinor = mockProduct.priceMinor + 100;
    fixture.guest.items[0].quantity = 2;
    fixture.guest.items[0].available = false;
  }
  fixture.guest.itemsSubtotalMinor = null;
  fixture.guest.canQuote = false;
  setup(fixture, '/basket', store);
  const quantity = await screen.findByLabelText(
    `Quantity for ${mockProduct.name}`,
  );
  expect(
    screen.getByRole('button', { name: 'Update quantity' }),
  ).toBeDisabled();
  expect(
    fixture.requests.filter((request) => request.method !== 'GET'),
  ).toHaveLength(0);
  await userEvent.clear(quantity);
  await userEvent.type(quantity, '1');
  await userEvent.click(
    screen.getByRole('button', { name: 'Accept current price' }),
  );
  await waitFor(() => expect(fixture.guest.items[0]?.priceChanged).toBe(false));
  expect(fixture.guest.items[0]?.quantity).toBe(1);
  expect(fixture.guest.items[0]?.acknowledgedPriceMinor).toBe(
    mockProduct.priceMinor + 100,
  );
});

it('permits removing an unavailable product without revealing its hidden name or price', async () => {
  const fixture = new BasketFixture();
  const store = seed(fixture);
  const item = fixture.guest.items[0];
  if (item) {
    item.name = null;
    item.currentPriceMinor = null;
    item.available = false;
  }
  fixture.guest.itemsSubtotalMinor = null;
  setup(fixture, '/basket', store);
  await userEvent.click(
    await screen.findByRole('button', { name: 'Remove Unavailable item 1' }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Your basket is empty' }),
  ).toBeInTheDocument();
});

it('preserves guest items through login and merges only after explicit confirmation', async () => {
  const fixture = new BasketFixture();
  const { store } = setup(fixture);
  await add();
  await userEvent.click(screen.getByRole('link', { name: 'View basket' }));
  const note = await screen.findByText(/Refreshing the page ends guest access/);
  await userEvent.click(within(note).getByRole('link', { name: 'Sign in' }));
  await userEvent.type(
    await screen.findByLabelText('Email address'),
    'customer@example.test',
  );
  await userEvent.type(
    screen.getByLabelText('Password'),
    'Synthetic password 123!',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('button', {
    name: 'Transfer guest items to my account basket',
  });
  expect(fixture.customer.items).toHaveLength(0);
  expect(fixture.consumed).toBe(false);
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Transfer guest items to my account basket',
    }),
  );
  await screen.findByText('Guest items transferred to your account basket.');
  expect(fixture.customer.items).toHaveLength(1);
  expect(fixture.consumed).toBe(true);
  const merge = fixture.requests.find((request) =>
    request.path.endsWith('/merge'),
  );
  expect(merge?.bearer).toBe(true);
  expect(merge?.guest).toBe(false);
  expect(JSON.stringify(store.getState())).not.toContain(guestToken);
});

it('never combines guest and customer headers or refreshes a login on guest rejection', async () => {
  const fixture = new BasketFixture();
  const store = seed(fixture);
  store.credentials.install(mockTokens());
  server.use(...basketHandlers(fixture));
  server.use(
    http.get(`*/api/v1/baskets/${guestBasketId}`, ({ request }) => {
      expect(request.headers.get('authorization')).toBeNull();
      expect(request.headers.get('x-guest-token')).toBe(guestToken);
      return HttpResponse.json(
        { error: { code: 'UNAUTHENTICATED' } },
        { status: 401 },
      );
    }),
  );
  let refreshed = false;
  server.use(
    http.post('*/api/v1/auth/refresh', () => {
      refreshed = true;
      return HttpResponse.json(mockTokens());
    }),
  );
  await expect(
    store.dispatch(basketApi.endpoints.basket.initiate('guest')).unwrap(),
  ).rejects.toBeDefined();
  expect(refreshed).toBe(false);
  expect(store.credentials.accessToken).toBe('c'.repeat(43));
});

it('loads a customer basket on a new signed-in visit while a new guest visit starts empty', async () => {
  const fixture = new BasketFixture();
  seed(fixture);
  fixture.customer.items = structuredClone(fixture.guest.items);
  fixture.customer.itemsSubtotalMinor = mockProduct.priceMinor;
  const store = createAppStore();
  store.credentials.install(mockTokens());
  setup(fixture, '/basket', store);
  expect(
    await screen.findByLabelText(`Quantity for ${mockProduct.name}`),
  ).toHaveValue(1);
  const guestStore = createAppStore();
  expect(
    await guestStore
      .dispatch(basketApi.endpoints.basket.initiate('guest'))
      .unwrap(),
  ).toBeNull();
  expect(
    fixture.requests.filter(
      (request) => request.path === '/api/v1/baskets' && !request.bearer,
    ),
  ).toHaveLength(0);
});

it('does not create baskets for an administrator account', async () => {
  const fixture = new BasketFixture();
  const store = createAppStore();
  store.credentials.install(mockTokens('administrator'));
  setup(fixture, '/basket', store);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'customer account',
  );
  expect(fixture.creates).toBe(0);
});

it('refetches a stale basket version and requires a newly intended change', async () => {
  const fixture = new BasketFixture();
  const store = seed(fixture);
  setup(fixture, '/basket', store);
  const quantity = await screen.findByLabelText(
    `Quantity for ${mockProduct.name}`,
  );
  fixture.guest.version = 2;
  await userEvent.clear(quantity);
  await userEvent.type(quantity, '2');
  await userEvent.click(
    screen.getByRole('button', { name: 'Update quantity' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'changed elsewhere',
  );
  expect(
    screen.queryByRole('button', { name: 'Retry same change' }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      fixture.requests.filter((request) => request.method === 'GET').length,
    ).toBeGreaterThan(1),
  );
  // A started GET is not a rendered current basket. Wait for readback, then
  // enter the new intent rather than racing the server-driven form reset.
  const refreshed = await store
    .dispatch(
      basketApi.endpoints.basket.initiate('guest', { subscribe: false }),
    )
    .unwrap();
  expect(refreshed?.version).toBe(2);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Refresh basket' }),
    ).toBeEnabled(),
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Update quantity' }),
    ).toBeEnabled(),
  );
  const currentQuantity = screen.getByLabelText(
    `Quantity for ${mockProduct.name}`,
  );
  await userEvent.clear(currentQuantity);
  await userEvent.type(currentQuantity, '2');
  await userEvent.click(
    screen.getByRole('button', { name: 'Update quantity' }),
  );
  await waitFor(() => expect(fixture.guest.items[0]?.quantity).toBe(2));
  const writes = fixture.requests.filter((request) =>
    request.path.endsWith('/items'),
  );
  expect(writes[0]?.key).not.toBe(writes[1]?.key);
  expect(writes[1]?.body).toEqual(
    expect.objectContaining({ expectedVersion: 2 }),
  );
});

it('refreshes stock after a rejected add without creating a basket item', async () => {
  const fixture = new BasketFixture();
  setup(fixture);
  let stock = 5;
  server.use(
    http.get('*/api/v1/products/:id', () =>
      HttpResponse.json({ data: { ...mockProduct, stock, images: [] } }),
    ),
    http.post('*/api/v1/baskets/items', () => {
      stock = 0;
      return HttpResponse.json(
        { error: { code: 'PRODUCT_UNAVAILABLE' } },
        { status: 409 },
      );
    }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add to basket' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'no longer available',
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Add to basket' }),
    ).toBeDisabled(),
  );
  expect(fixture.guest.items).toHaveLength(0);
});

it('does not fall back to a guest basket when account verification is offline', async () => {
  const fixture = new BasketFixture();
  const store = createAppStore();
  store.credentials.install(mockTokens());
  server.use(http.get('*/api/v1/me', () => HttpResponse.error()));
  setup(fixture, '/basket', store);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'could not verify your account',
  );
  expect(fixture.creates).toBe(0);
  server.resetHandlers();
  server.use(...basketHandlers(fixture));
  await userEvent.click(screen.getByRole('button', { name: 'Retry account' }));
  await screen.findByRole('heading', { name: 'Your basket is empty' });
  expect(
    fixture.requests
      .filter((request) => request.method === 'POST')
      .every((request) => request.bearer && !request.guest),
  ).toBe(true);
  expect(
    screen.queryByText(/Refreshing the page ends guest access/),
  ).not.toBeInTheDocument();
});

it('lets a signed-in customer review changed guest prices before explicitly transferring items', async () => {
  const fixture = new BasketFixture();
  const store = seed(fixture);
  store.credentials.install(mockTokens());
  const item = fixture.guest.items[0];
  if (item) {
    item.priceChanged = true;
    item.currentPriceMinor = mockProduct.priceMinor + 100;
  }
  setup(fixture, '/basket', store);
  await userEvent.click(
    await screen.findByText('Review guest items before transfer'),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Accept current price' }),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Accept current price' }),
    ).not.toBeInTheDocument(),
  );
  const guestWrite = fixture.requests.find((request) =>
    request.path.endsWith('/items'),
  );
  expect(guestWrite?.guest).toBe(true);
  expect(guestWrite?.bearer).toBe(false);
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Transfer guest items to my account basket',
    }),
  );
  await screen.findByText('Guest items transferred to your account basket.');
  expect(store.credentials.accessToken).toBe('c'.repeat(43));
  expect(fixture.consumed).toBe(true);
});

it('redacts malformed guest-creation responses before storing errors in Redux', async () => {
  server.use(
    http.post(
      '*/api/v1/baskets',
      () =>
        new HttpResponse(`{"data":{"guestToken":"${guestToken}"`, {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
  const store = createAppStore();
  await expect(
    store.dispatch(basketApi.endpoints.createBasket.initiate('guest')).unwrap(),
  ).rejects.toBeDefined();
  expect(JSON.stringify(store.getState())).not.toContain(guestToken);
  expect(store.credentials.basket.guestIdentity()).toBeUndefined();
});
