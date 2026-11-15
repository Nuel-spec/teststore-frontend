import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import {
  SellerOrdersFixture,
  sellerOrder,
} from '../../test/seller-orders-fixtures';
import { sellerOrdersHandlers } from '../../test/seller-orders-handlers';
import { portionSchema, transitionSchema } from './contracts';
const detailPath = `/seller/orders/${sellerOrder.suborderId}`;
function setup(fixture = new SellerOrdersFixture(), path = '/seller/orders') {
  server.use(...sellerOrdersHandlers(fixture));
  const store = createAppStore();
  store.credentials.install(mockTokens('seller'));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router };
}
async function review() {
  const button = await screen.findByRole('button', {
    name: /Review change to/,
  });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}
async function confirm() {
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm status change' }),
  );
}
it('loads delivered and cancelled portions with textual database versions', async () => {
  const fixture = new SellerOrdersFixture();
  fixture.portions[0]!.status = 'delivered';
  fixture.portions[0]!.version = 4;
  const cancelled = structuredClone(sellerOrder);
  cancelled.suborderId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  cancelled.snapshot.id = cancelled.suborderId;
  cancelled.status = 'cancelled';
  cancelled.version = 2;
  fixture.portions.push(cancelled);
  setup(fixture);
  await screen.findByRole('link', {
    name: `Portion ${sellerOrder.suborderId}`,
  });
  expect(screen.getByText('Delivered', { selector: 'span' })).toBeVisible();
  expect(screen.getByText('Cancelled', { selector: 'span' })).toBeVisible();
  await userEvent.click(
    screen.getByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  );
  await screen.findByRole('heading', { name: 'Purchased items' });
  expect(screen.getByText('4', { selector: 'dd' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Review change/ })).toBeNull();
});
it('normalizes bounded digit-string versions while keeping numeric response versions supported', () => {
  for (const version of [4, '4', '4294967295']) {
    expect(portionSchema.parse({ ...sellerOrder, version }).version).toBe(
      Number(version),
    );
  }
  for (const version of [
    '',
    '0',
    '04',
    '-1',
    '1.5',
    '1e2',
    ' 4 ',
    '4294967296',
    '99999999999999999999',
    0,
    true,
    null,
  ]) {
    expect(portionSchema.safeParse({ ...sellerOrder, version }).success).toBe(
      false,
    );
  }
});
it('loads seller-owned paid portions and keeps current-page status filters in the URL', async () => {
  const { fixture, router } = setup();
  await screen.findByRole('link', {
    name: `Portion ${sellerOrder.suborderId}`,
  });
  expect(screen.getByText(/Item subtotal/)).toHaveTextContent('50,000.00');
  await userEvent.selectOptions(
    screen.getByLabelText('Status on this page'),
    'cancelled',
  );
  expect(router.state.location.search).toBe('?status=cancelled');
  expect(screen.getByText(/No matching order portions/)).toBeVisible();
  expect(fixture.requests.every((r) => !r.url.includes('status='))).toBe(true);
  await router.navigate(-1);
  await screen.findByRole('link', {
    name: `Portion ${sellerOrder.suborderId}`,
  });
});
it('loads detail only from the owned page without contacting the customer order service', async () => {
  const { fixture } = setup(undefined, detailPath);
  await screen.findByRole('heading', { name: 'Purchased items' });
  expect(
    screen.getByRole('heading', { name: 'Synthetic ceramic mug' }),
  ).toBeVisible();
  expect(
    screen.getByText(/Customer contact details are unavailable/),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: /cancel order|refund|ship order/i }),
  ).toBeNull();
  expect(
    fixture.requests.every(
      (r) => new URL(r.url).pathname === '/api/v1/seller/orders',
    ),
  ).toBe(true);
});
it('requires confirmation, permits cancellation of review and submits exact versioned seller preparation fields', async () => {
  const { fixture } = setup(undefined, detailPath);
  await review();
  expect(fixture.requests.some((r) => r.method === 'PATCH')).toBe(false);
  await userEvent.click(
    screen.getByRole('button', { name: 'Keep current status' }),
  );
  expect(
    screen.queryByRole('button', { name: 'Confirm status change' }),
  ).toBeNull();
  await review();
  await confirm();
  await screen.findByText(
    'Preparation status saved. Current order data has been refreshed.',
  );
  expect(fixture.requests.find((r) => r.method === 'PATCH')?.body).toEqual({
    status: 'processing',
    expectedVersion: 1,
    reasonCode: 'seller_ready',
  });
  expect(
    fixture.requests
      .find((r) => r.method === 'PATCH')
      ?.headers.get('X-Order-Token'),
  ).toBeNull();
  await review();
  await confirm();
  await screen.findByText(/No further seller preparation action/);
  expect(fixture.portions[0]?.status).toBe('ready_for_handoff');
});
it('locks stale actions until an explicit refresh and never retries automatically', async () => {
  const { fixture } = setup(undefined, detailPath);
  await review();
  fixture.portions[0]!.version++;
  await confirm();
  await screen.findByText(/changed elsewhere/);
  expect(screen.getByRole('button', { name: /Review change/ })).toBeDisabled();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh order portion' }),
  );
  await screen.findByText(/Current order data loaded/);
  expect(screen.getByRole('button', { name: /Review change/ })).toBeEnabled();
});
it('reconciles a lost successful response by reading, without repeating the preparation change', async () => {
  const { fixture } = setup(undefined, detailPath);
  await review();
  fixture.loseNext = true;
  await confirm();
  await screen.findByText(/Further changes are locked/);
  expect(fixture.portions[0]?.status).toBe('processing');
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh order portion' }),
  );
  await screen.findByText(/Current order data loaded/);
  expect(
    screen.getByRole('button', { name: 'Review change to Ready for handoff' }),
  ).toBeEnabled();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});
it.each([
  'CANCELLATION_PENDING',
  'ORDER_NOT_FULFILLABLE',
  'INVALID_FULFILMENT_TRANSITION',
  'RATE_LIMITED',
])('handles %s with locked changes and sanitized feedback', async (code) => {
  const fixture = new SellerOrdersFixture();
  fixture.actionError = code;
  setup(fixture, detailPath);
  await review();
  await confirm();
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Further changes are locked');
  expect(alert).not.toHaveTextContent(code);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});
it('rejects a successful mutation response for a different portion', async () => {
  const fixture = new SellerOrdersFixture();
  fixture.invalidReceipt = true;
  setup(fixture, detailPath);
  await review();
  await confirm();
  await screen.findByText(/result could not be confirmed/);
  expect(screen.getByRole('button', { name: /Review change/ })).toBeDisabled();
});
it('rejects another seller’s projection without rendering its item data', async () => {
  const fixture = new SellerOrdersFixture();
  fixture.portions[0]!.snapshot.sellerId = sellerOrder.orderId;
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry loading' });
  expect(screen.queryByText(/Synthetic ceramic mug/)).toBeNull();
});
it('rejects mismatched item ownership without displaying the portion', async () => {
  const fixture = new SellerOrdersFixture();
  fixture.portions[0]!.snapshot.items[0]!.sellerId = sellerOrder.orderId;
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry loading' });
  expect(
    screen.queryByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  ).toBeNull();
});
it.each(['?after=invalid', '?status=unknown', '/invalid'])(
  'does not fetch invalid seller-order links %s',
  async (suffix) => {
    const { fixture } = setup(undefined, `/seller/orders${suffix}`);
    await screen.findByText(/invalid cursor, status or portion ID/);
    expect(fixture.requests).toHaveLength(0);
  },
);
it('keeps a later-page cursor in detail links and reports missing portions honestly', async () => {
  const after = '11111111-1111-4111-8111-111111111111';
  const { fixture } = setup(undefined, `/seller/orders?after=${after}`);
  await userEvent.click(
    await screen.findByRole('link', {
      name: `Portion ${sellerOrder.suborderId}`,
    }),
  );
  await screen.findByRole('heading', { name: 'Purchased items' });
  expect(
    screen.getByRole('link', { name: 'Back to seller orders' }),
  ).toHaveAttribute('href', `/seller/orders?after=${after}`);
  expect(fixture.requests.every((r) => r.url.includes(`after=${after}`))).toBe(
    true,
  );
});
it('does not pretend to have a detail read for an absent portion', async () => {
  setup(undefined, `/seller/orders/${sellerOrder.orderId}`);
  await screen.findByRole('heading', {
    name: 'Order portion not on this page',
  });
  expect(screen.queryByRole('heading', { name: 'Purchased items' })).toBeNull();
});
it.each([
  'cancelled',
  'ready_for_pickup',
  'shipped',
  'delivered',
  'collected',
  'ready_for_handoff',
] as const)('keeps %s read-only for sellers', async (status) => {
  const fixture = new SellerOrdersFixture();
  fixture.portions[0]!.status = status;
  setup(fixture, detailPath);
  await screen.findByText(/No further seller preparation action/);
  expect(screen.queryByRole('button', { name: /Review change/ })).toBeNull();
});
it('recovers a failed list read and denies operations after seller suspension', async () => {
  const fixture = new SellerOrdersFixture();
  fixture.readError = 'INTERNAL_ERROR';
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry loading' });
  fixture.readError = null;
  await userEvent.click(
    await screen.findByRole('button', { name: 'Retry loading' }),
  );
  await screen.findByRole('link', {
    name: `Portion ${sellerOrder.suborderId}`,
  });
  fixture.approved = false;
  await userEvent.click(screen.getByRole('button', { name: 'Refresh orders' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Seller approval is required',
  );
  expect(
    screen.queryByRole('link', { name: `Portion ${sellerOrder.suborderId}` }),
  ).toBeNull();
});
it('rejects non-seller transition fields and does not render raw backend messages', async () => {
  expect(
    transitionSchema.safeParse({
      status: 'shipped',
      expectedVersion: 1,
      reasonCode: 'seller_ready',
    }).success,
  ).toBe(false);
  setup(undefined, detailPath);
  await review();
  server.use(
    http.patch('*/api/v1/seller/orders/:id/status', () =>
      HttpResponse.json(
        {
          error: { code: 'INTERNAL_ERROR', message: 'private backend detail' },
        },
        { status: 500 },
      ),
    ),
  );
  await confirm();
  const alert = await screen.findByRole('alert');
  expect(
    within(alert).getByText(/result could not be confirmed/),
  ).toBeVisible();
  expect(screen.queryByText(/private backend detail/)).toBeNull();
});
