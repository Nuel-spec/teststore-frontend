import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { checkoutHandlers } from '../../test/checkout-handlers';
import {
  CheckoutFixture,
  orderId,
  orderToken,
  optionId,
  testAddress,
  checkoutOptions,
  makeQuote,
} from '../../test/checkout-fixtures';
import { guestBasketId, guestToken } from '../../test/basket-fixtures';
import { mockTokens } from '../../test/auth-fixtures';
import { checkoutApi } from './api';

function setup(
  fixture = new CheckoutFixture(),
  path = '/checkout',
  customer = false,
) {
  server.use(...checkoutHandlers(fixture));
  const store = createAppStore();
  store.credentials.basket.installGuest(guestBasketId, guestToken);
  store.credentials.checkout.installGuest(orderId, orderToken);
  if (customer) store.credentials.install(mockTokens());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router, fixture };
}
async function quote() {
  await userEvent.selectOptions(
    await screen.findByLabelText('Delivery or pickup'),
    optionId,
  );
  await userEvent.type(
    screen.getByLabelText('Recipient name'),
    testAddress.recipient,
  );
  await userEvent.type(
    screen.getByLabelText('Phone number'),
    testAddress.phone,
  );
  await userEvent.type(
    screen.getByLabelText('Street address'),
    testAddress.line1,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Review quote' }));
}
async function initialize() {
  await userEvent.type(
    await screen.findByLabelText('Email for payment receipt'),
    'guest@example.test',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Prepare online payment' }),
  );
  await screen.findByText(/FAKE provider/);
}
async function checkPaymentStatus() {
  const button = screen.getByRole('button', { name: 'Check payment status' });
  // Initialization also refetches the order; its provider label can appear
  // before that read finishes and enables verification.
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}
it('waits for the order refresh to enable verification after initialization', async () => {
  const fixture = new CheckoutFixture();
  let releaseRefresh = () => {};
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  server.use(
    http.get(`*/api/v1/orders/${orderId}`, async ({ request }) => {
      if (
        fixture.requests.some(
          (request) =>
            request.method === 'GET' &&
            request.path === `/api/v1/orders/${orderId}`,
        )
      )
        await refreshGate;
      return HttpResponse.json(
        fixture.handle(
          'GET',
          new URL(request.url).pathname,
          request.headers,
          undefined,
        ).json,
      );
    }),
  );
  try {
    await initialize();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Check payment status' }),
      ).toBeDisabled(),
    );
    const verification = checkPaymentStatus();
    releaseRefresh();
    await verification;
    await screen.findByRole('link', { name: 'Download JSON receipt' });
    expect(
      fixture.requests.filter(
        (request) => request.path === '/api/v1/payments/verify',
      ),
    ).toHaveLength(1);
  } finally {
    releaseRefresh();
  }
});
it('quotes, reserves, verifies synthetic guest payment and downloads a labeled receipt without exposing credentials in Redux', async () => {
  const { store, fixture, router } = setup();
  await quote();
  await userEvent.click(
    await screen.findByRole('button', { name: /Place order/ }),
  );
  await initialize();
  expect(
    screen.queryByRole('link', { name: /Open secure/ }),
  ).not.toBeInTheDocument();
  await checkPaymentStatus();
  await screen.findByRole('link', { name: 'Download JSON receipt' });
  expect(screen.getByText(/FAKE receipt/)).toBeInTheDocument();
  expect(router.state.location.pathname).toBe(`/checkout/orders/${orderId}`);
  const state = JSON.stringify(store.getState());
  expect(state).not.toContain(guestToken);
  expect(state).not.toContain(orderToken);
  const creation = fixture.requests.find(
    (request) => request.path === '/api/v1/orders' && request.method === 'POST',
  );
  expect(creation?.headers.get('x-guest-token')).toBe(guestToken);
  const payment = fixture.requests.find(
    (request) => request.path === '/api/v1/payments/initialize',
  );
  expect(payment?.headers.get('x-order-token')).toBe(orderToken);
  expect(payment?.headers.has('x-guest-token')).toBe(false);
  expect(payment?.headers.has('authorization')).toBe(false);
}, 15000);
it('does not trust success callback parameters and verifies a pending reference with the backend', async () => {
  const fixture = new CheckoutFixture();
  fixture.verifyState = 'pending';
  setup(
    fixture,
    `/checkout/orders/${orderId}?guest=1&status=success&reference=${fixture.payment.reference}`,
  );
  await screen.findByRole('heading', { name: 'Complete your payment' });
  expect(
    screen.queryByRole('link', { name: 'Download JSON receipt' }),
  ).not.toBeInTheDocument();
  expect(
    fixture.requests.some((request) => request.path.includes('/verify')),
  ).toBe(false);
  await checkPaymentStatus();
  await screen.findByText(/Payment remains pending/);
  expect(
    screen.queryByRole('heading', { name: 'Payment confirmed' }),
  ).not.toBeInTheDocument();
});
it('blocks order placement for a stale quote and keeps basket review actionable', async () => {
  const fixture = new CheckoutFixture();
  fixture.quoteError = 'QUOTE_STALE';
  setup(fixture);
  await quote();
  await screen.findByText(/Prices, availability or delivery settings changed/);
  expect(
    screen.queryByRole('button', { name: /Place order/ }),
  ).not.toBeInTheDocument();
  expect(
    fixture.requests.some((request) => request.path === '/api/v1/orders'),
  ).toBe(false);
});
it('recovers an order after a lost creation response with the exact body and operation key', async () => {
  const { fixture } = setup();
  let lose = true;
  server.use(
    http.post('*/api/v1/orders', async ({ request }) => {
      const result = fixture.handle(
        'POST',
        '/api/v1/orders',
        request.headers,
        await request.json(),
      );
      if (lose) {
        lose = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(result.json, { status: result.status });
    }),
  );
  await quote();
  await userEvent.click(
    await screen.findByRole('button', { name: /Place order/ }),
  );
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'Recover order with same request',
    }),
  );
  await screen.findByRole('heading', { name: 'Complete your payment' });
  const requests = fixture.requests.filter(
    (request) => request.path === '/api/v1/orders',
  );
  expect(requests).toHaveLength(2);
  expect(requests[0]?.body).toEqual(requests[1]?.body);
  expect(requests[0]?.headers.get('idempotency-key')).toBe(
    requests[1]?.headers.get('idempotency-key'),
  );
});
it('recovers an uncertain quote with the same body and key while freezing address edits', async () => {
  const { fixture } = setup();
  let lose = true;
  server.use(
    http.post('*/api/v1/checkout/quotes', async ({ request }) => {
      const result = fixture.handle(
        'POST',
        '/api/v1/checkout/quotes',
        request.headers,
        await request.json(),
      );
      if (lose) {
        lose = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(result.json, { status: result.status });
    }),
  );
  await quote();
  await screen.findByRole('button', { name: 'Retry same quote request' });
  expect(screen.getByLabelText('Street address')).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same quote request' }),
  );
  await screen.findByRole('button', { name: /Place order/ });
  const attempts = fixture.requests.filter((request) =>
    request.path.endsWith('/quotes'),
  );
  expect(attempts).toHaveLength(2);
  expect(attempts[0]?.body).toEqual(attempts[1]?.body);
  expect(attempts[0]?.headers.get('idempotency-key')).toBe(
    attempts[1]?.headers.get('idempotency-key'),
  );
});
it('retains the same payment initialization key and email after an uncertain response', async () => {
  const fixture = new CheckoutFixture();
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  let lose = true;
  server.use(
    http.post('*/api/v1/payments/initialize', async ({ request }) => {
      const result = fixture.handle(
        'POST',
        '/api/v1/payments/initialize',
        request.headers,
        await request.json(),
      );
      if (lose) {
        lose = false;
        return HttpResponse.error();
      }
      return HttpResponse.json(result.json);
    }),
  );
  await userEvent.type(
    await screen.findByLabelText('Email for payment receipt'),
    'guest@example.test',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Prepare online payment' }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Recover same payment attempt' }),
  );
  await screen.findByText(/FAKE provider/);
  const attempts = fixture.requests.filter((request) =>
    request.path.endsWith('/initialize'),
  );
  expect(attempts).toHaveLength(2);
  expect(attempts[0]?.body).toEqual(attempts[1]?.body);
  expect(attempts[0]?.headers.get('idempotency-key')).toBe(
    attempts[1]?.headers.get('idempotency-key'),
  );
});
it('shows review status without a receipt or another payment link', async () => {
  const fixture = new CheckoutFixture();
  fixture.verifyState = 'review';
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  await initialize();
  await checkPaymentStatus();
  await screen.findByRole('heading', {
    name: 'Your payment needs support review',
  });
  expect(
    screen.queryByRole('link', { name: 'Download JSON receipt' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: /Open secure/ }),
  ).not.toBeInTheDocument();
});
it('uses saved customer addresses without sending basket guest credentials', async () => {
  const { fixture } = setup(new CheckoutFixture(), '/checkout', true);
  await userEvent.selectOptions(
    await screen.findByLabelText('Delivery or pickup'),
    optionId,
  );
  await screen.findByRole('option', { name: /Synthetic Buyer/ });
  await userEvent.selectOptions(
    screen.getByLabelText('Saved address'),
    optionId,
  );
  expect(screen.getByLabelText('Street address')).toHaveValue(
    testAddress.line1,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Review quote' }));
  await screen.findByRole('button', { name: /Place order/ });
  const request = fixture.requests.find((request) =>
    request.path.endsWith('/quotes'),
  );
  expect(request?.headers.has('authorization')).toBe(true);
  expect(request?.headers.has('x-guest-token')).toBe(false);
});
it('cancels an unpaid order and never offers another payment on the closed order', async () => {
  setup(new CheckoutFixture(), `/checkout/orders/${orderId}?guest=1`);
  await userEvent.click(await screen.findByText('Cancel this unpaid order'));
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm cancellation' }),
  );
  await screen.findByRole('heading', { name: 'This order is closed' });
  expect(
    screen.queryByRole('button', { name: 'Prepare online payment' }),
  ).not.toBeInTheDocument();
});
it('rejects malformed order creation without putting a partial tracking token into Redux', async () => {
  const { store } = setup();
  server.use(
    http.post('*/api/v1/orders', () =>
      HttpResponse.json({ data: { orderToken } }),
    ),
  );
  await quote();
  await userEvent.click(
    await screen.findByRole('button', { name: /Place order/ }),
  );
  await screen.findByRole('button', {
    name: 'Recover order with same request',
  });
  expect(JSON.stringify(store.getState())).not.toContain(orderToken);
});
it('isolates a guest order from a logged-in customer, including its 401 response', async () => {
  const { store } = setup(
    new CheckoutFixture(),
    `/checkout/orders/${orderId}?guest=1`,
    true,
  );
  server.use(
    http.get(`*/api/v1/orders/${orderId}`, ({ request }) => {
      expect(request.headers.get('x-order-token')).toBe(orderToken);
      expect(request.headers.has('authorization')).toBe(false);
      expect(request.headers.has('x-guest-token')).toBe(false);
      return HttpResponse.json(
        { error: { code: 'UNAUTHENTICATED' } },
        { status: 401 },
      );
    }),
  );
  await screen.findByText(/Access could not be verified/);
  expect(store.credentials.accessToken).toBe(mockTokens().data.accessToken);
});
it('cannot recover a guest order in a new store without its in-memory credential', async () => {
  const store = createAppStore();
  const result = await store.dispatch(
    checkoutApi.endpoints.checkoutOrder.initiate({
      scope: 'guest',
      id: orderId,
    }),
  );
  expect(result.error).toMatchObject({ status: 401 });
  store.dispatch(checkoutApi.util.resetApiState());
});
it('rejects non-HTTPS and unrelated hosted checkout URLs', async () => {
  const fixture = new CheckoutFixture();
  fixture.payment.provider = 'paystack_test';
  fixture.payment.authorizationUrl = 'javascript:alert(1)';
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  await userEvent.type(
    await screen.findByLabelText('Email for payment receipt'),
    'guest@example.test',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Prepare online payment' }),
  );
  await screen.findByText(/A hosted payment page is not available/);
  expect(
    screen.queryByRole('link', { name: /Open secure/ }),
  ).not.toBeInTheDocument();
});
it('does not send quote or order requests for an empty basket', async () => {
  const fixture = new CheckoutFixture();
  fixture.basket.guest.items = [];
  fixture.basket.guest.canQuote = false;
  setup(fixture);
  await screen.findByRole('heading', { name: 'Review your basket first' });
  expect(
    fixture.requests.some(
      (request) =>
        request.method === 'POST' && !request.path.endsWith('/baskets'),
    ),
  ).toBe(false);
});
it('allows an expired order reference to be checked without allowing new payment initialization', async () => {
  const fixture = new CheckoutFixture();
  fixture.order.status = 'expired';
  fixture.verifyState = 'review';
  setup(
    fixture,
    `/checkout/orders/${orderId}?guest=1&reference=${fixture.payment.reference}`,
  );
  await screen.findByRole('heading', { name: 'This order is closed' });
  expect(
    screen.queryByRole('button', { name: 'Prepare online payment' }),
  ).not.toBeInTheDocument();
  await checkPaymentStatus();
  await screen.findByRole('heading', {
    name: 'Your payment needs support review',
  });
});

it('quotes configured pickup without sending a buyer delivery address', async () => {
  const { fixture } = setup();
  server.use(
    http.get('*/api/v1/checkout/options', () =>
      HttpResponse.json({
        data: {
          ...checkoutOptions,
          options: [
            {
              ...checkoutOptions.options[0],
              kind: 'pickup',
              address: '2 Synthetic Pickup Street',
            },
          ],
        },
      }),
    ),
    http.post('*/api/v1/checkout/quotes', async ({ request }) => {
      const body: unknown = await request.json();
      expect(body).not.toHaveProperty('address');
      fixture.handle('POST', '/api/v1/checkout/quotes', request.headers, body);
      return HttpResponse.json(
        {
          data: {
            ...makeQuote(),
            fulfilment: {
              ...makeQuote().fulfilment,
              kind: 'pickup',
              address: '2 Synthetic Pickup Street',
            },
          },
        },
        { status: 201 },
      );
    }),
  );
  await userEvent.selectOptions(
    await screen.findByLabelText('Delivery or pickup'),
    optionId,
  );
  expect(screen.queryByLabelText('Street address')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Review quote' }));
  await screen.findByRole('button', { name: /Place order/ });
  expect(screen.getByText('2 Synthetic Pickup Street')).toBeInTheDocument();
});

it('offers an explicit payment status retry after provider uncertainty without claiming success', async () => {
  setup(new CheckoutFixture(), `/checkout/orders/${orderId}?guest=1`);
  await initialize();
  server.use(
    http.post('*/api/v1/payments/verify', () =>
      HttpResponse.json(
        { error: { code: 'PAYMENT_PROVIDER_UNCERTAIN' } },
        { status: 503 },
      ),
    ),
  );
  await checkPaymentStatus();
  await screen.findByText(/Payment could not be confirmed/);
  expect(
    screen.queryByRole('link', { name: 'Download JSON receipt' }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Check payment status' }),
    ).toBeEnabled(),
  );
});

it('renders a genuine hosted test URL while preserving the test-mode label', async () => {
  const fixture = new CheckoutFixture();
  fixture.payment.provider = 'paystack_test';
  fixture.payment.authorizationUrl =
    'https://checkout.paystack.com/synthetic-test';
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  await userEvent.type(
    await screen.findByLabelText('Email for payment receipt'),
    'guest@example.test',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Prepare online payment' }),
  );
  const link = await screen.findByRole('link', {
    name: 'Open secure Paystack payment',
  });
  expect(link).toHaveAttribute('href', fixture.payment.authorizationUrl);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByText(/Paystack TEST mode/)).toBeInTheDocument();
});

it('saves a validated customer address and completes account checkout without guest credentials', async () => {
  const { fixture } = setup(new CheckoutFixture(), '/checkout', true);
  await userEvent.selectOptions(
    await screen.findByLabelText('Delivery or pickup'),
    optionId,
  );
  await screen.findByRole('option', { name: /Synthetic Buyer/ });
  await userEvent.selectOptions(
    screen.getByLabelText('Saved address'),
    optionId,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Save address to account' }),
  );
  await screen.findByText('Address saved to your account.');
  await userEvent.click(screen.getByRole('button', { name: 'Review quote' }));
  await userEvent.click(
    await screen.findByRole('button', { name: /Place order/ }),
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Prepare online payment' }),
  );
  await screen.findByText(/FAKE provider/);
  await checkPaymentStatus();
  await screen.findByRole('link', { name: 'Download JSON receipt' });
  const writes = fixture.requests.filter(
    (request) => request.method === 'POST',
  );
  expect(
    writes.some((request) => request.path === '/api/v1/me/addresses'),
  ).toBe(true);
  for (const request of writes) {
    expect(request.headers.has('authorization')).toBe(true);
    expect(request.headers.has('x-guest-token')).toBe(false);
    expect(request.headers.has('x-order-token')).toBe(false);
  }
}, 15000);

it('refreshes the order when initialization recovers an already-paid intent', async () => {
  const fixture = new CheckoutFixture();
  fixture.payment = {
    ...fixture.payment,
    provider: 'paystack_test',
    status: 'paid',
    authorizationUrl: 'https://checkout.paystack.com/synthetic-paid',
  };
  setup(fixture, `/checkout/orders/${orderId}?guest=1`);
  server.use(
    http.post('*/api/v1/payments/initialize', async ({ request }) => {
      const result = fixture.handle(
        'POST',
        '/api/v1/payments/initialize',
        request.headers,
        await request.json(),
      );
      fixture.order = { ...fixture.order, status: 'paid', version: 2 };
      return HttpResponse.json(result.json);
    }),
  );
  await userEvent.type(
    await screen.findByLabelText('Email for payment receipt'),
    'guest@example.test',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Prepare online payment' }),
  );
  await screen.findByRole('link', { name: 'Download JSON receipt' });
  expect(
    screen.queryByRole('link', { name: 'Open secure Paystack payment' }),
  ).not.toBeInTheDocument();
  expect(screen.getByText(/TEST receipt/)).toBeInTheDocument();
});
