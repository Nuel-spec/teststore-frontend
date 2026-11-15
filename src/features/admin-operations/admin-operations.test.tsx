import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse, delay } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import {
  AdminOperationsFixture,
  operationalOrderId,
  operationalPortionId,
} from '../../test/admin-operations-fixtures';
import { adminOperationsHandlers } from '../../test/admin-operations-handlers';
import { mockProduct } from '../../test/catalogue-fixtures';
import type { User } from '../auth/contracts';
import {
  createRequest,
  orderChange,
  portionChange,
  ngn,
  version,
} from './contracts';
const path = `/admin/orders/${operationalOrderId}`;
function setup(
  fixture = new AdminOperationsFixture(),
  url = path,
  role: User['role'] = 'administrator',
) {
  server.use(
    ...adminOperationsHandlers(fixture),
    http.get('*/api/v1/me', () => HttpResponse.json(mockUser(role))),
  );
  const store = createAppStore();
  store.credentials.install(mockTokens(role));
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router };
}
async function form(name: string) {
  const region = await screen.findByRole('form', { name });
  await waitFor(() => expect(within(region).getByRole('button')).toBeEnabled());
  return within(region);
}
async function review(
  name = 'Fulfilment change',
  target?: string,
  reason?: string,
) {
  const f = await form(name);
  if (target) await userEvent.selectOptions(f.getByLabelText('Action'), target);
  if (reason) await userEvent.selectOptions(f.getByLabelText('Reason'), reason);
  await userEvent.click(
    f.getByLabelText(
      'I reviewed the current records and operational evidence.',
    ),
  );
  await userEvent.click(f.getByRole('button'));
  await screen.findByRole('group', { name: 'Confirm operational change' });
}
async function confirm() {
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm operation' }),
  );
}
async function saved() {
  await screen.findByText(/Operation recorded/);
}
async function refresh() {
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Refresh order and progress' }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh order and progress' }),
  );
  await screen.findByText(/Current order and progress loaded/);
}
async function requestUnits(
  kind: 'return' | 'cancellation' = 'return',
  quantity = '1',
) {
  const summary = screen.getByText('Create return or cancellation request');
  await userEvent.click(summary);
  const f = await form('Return or cancellation request');
  await userEvent.selectOptions(f.getByLabelText('Request kind'), kind);
  const input = f.getByLabelText(/Requested units/);
  await userEvent.clear(input);
  await userEvent.type(input, quantity);
  await userEvent.click(
    f.getByLabelText(
      'I reviewed the current records and operational evidence.',
    ),
  );
  await userEvent.click(f.getByRole('button'));
  await screen.findByRole('group', { name: 'Confirm operational change' });
}
it('looks up only known IDs without inventing a global orders endpoint', async () => {
  const { fixture, router } = setup(undefined, '/admin/orders');
  await screen.findByText(
    /marketplace-wide order or delivery queue is unavailable/,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Open order' }));
  await screen.findByText('Enter a valid order ID.');
  expect(fixture.requests).toHaveLength(0);
  await userEvent.type(screen.getByLabelText('Order ID'), operationalOrderId);
  await userEvent.click(screen.getByRole('button', { name: 'Open order' }));
  await screen.findByRole('heading', { name: 'Order snapshot' });
  expect(router.state.location.pathname).toBe(path);
  expect(
    fixture.requests.every(
      (r) =>
        r.method === 'GET' &&
        new URL(r.url).pathname.endsWith(operationalOrderId),
    ),
  ).toBe(true);
});
it.each([
  '/admin/orders/nope',
  '/admin/returns?after=',
  '/admin/returns?status=bad',
  '/admin/returns/nope?orderId=' + operationalOrderId,
  '/admin/returns/88888888-8888-4888-8888-000000000001',
])('rejects invalid links %s without operation requests', async (url) => {
  const { fixture } = setup(undefined, url);
  await screen.findByRole('alert');
  expect(fixture.requests).toHaveLength(0);
});
it('requires acknowledgement and confirmation, and cancel sends no write', async () => {
  const { fixture } = setup();
  const f = await form('Fulfilment change');
  await userEvent.click(f.getByRole('button'));
  await screen.findByText(/Confirm you reviewed/);
  await review();
  expect(fixture.requests.some((r) => r.method !== 'GET')).toBe(false);
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel operation' }),
  );
  expect(
    (await form('Fulfilment change')).getByLabelText(/I reviewed/),
  ).not.toBeChecked();
  expect(fixture.requests.some((r) => r.method !== 'GET')).toBe(false);
});
it('records delivery milestones without changing paid payment or immutable amounts', async () => {
  const { fixture } = setup();
  for (const status of [
    'processing',
    'ready_for_handoff',
    'shipped',
    'delivered',
  ]) {
    await review('Fulfilment change', status, 'company_update');
    await confirm();
    await saved();
  }
  expect(fixture.order.status).toBe('paid');
  expect(fixture.progress.status).toBe('completed');
  expect(fixture.progress.events).toHaveLength(4);
  expect(screen.queryByRole('form', { name: 'Fulfilment change' })).toBeNull();
  expect(
    fixture.requests.filter((r) => r.method === 'PATCH').map((r) => r.body),
  ).toEqual(
    ['processing', 'ready_for_handoff', 'shipped', 'delivered'].map(
      (status, i) => ({
        status,
        reasonCode: 'company_update',
        expectedVersion: i + 1,
      }),
    ),
  );
  expect(
    screen.getByText(/Original purchase values stay unchanged/),
  ).toBeVisible();
});
it('uses pickup transitions and selected-order ready views without shipping controls', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.order.fulfilment.kind = 'pickup';
  fixture.order.fulfilment.address = 'Synthetic pickup desk';
  fixture.setStatus('processing');
  setup(fixture);
  const f = await form('Fulfilment change');
  expect(
    within(f.getByLabelText('Action')).queryByRole('option', {
      name: 'Shipped',
    }),
  ).toBeNull();
  await review('Fulfilment change', 'ready_for_pickup', 'pickup_confirmed');
  await confirm();
  await saved();
  await userEvent.click(
    screen
      .getByRole('navigation', { name: 'Order operations' })
      .querySelector('a[href*="ready-for-pickup"]')!,
  );
  await screen.findByRole('heading', { name: 'Ready-for-pickup portions' });
  await review('Fulfilment change', 'collected');
  await confirm();
  await saved();
  await screen.findByText(/No matching fulfilment portions/);
  expect(fixture.order.status).toBe('paid');
});
it.each(['cancelled', 'failed'] as const)(
  'confirms unpaid %s and releases only once',
  async (status) => {
    const fixture = new AdminOperationsFixture();
    fixture.order.status = 'pending_payment';
    fixture.order.version = 1;
    fixture.progress.portions = [];
    setup(fixture);
    await review('Unpaid order change', status);
    await confirm();
    await saved();
    expect(fixture.releases).toBe(1);
    expect(fixture.order.status).toBe(status);
    expect(
      screen.queryByRole('form', { name: 'Unpaid order change' }),
    ).toBeNull();
  },
);
it('reports committed expiry rather than claiming the requested cancellation succeeded', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.order.status = 'pending_payment';
  fixture.order.version = 1;
  fixture.progress.portions = [];
  fixture.expireOnChange = true;
  setup(fixture);
  await review('Unpaid order change');
  await confirm();
  await saved();
  expect(screen.getByText(/Operation recorded \(Expired\)/)).toBeVisible();
  expect(fixture.order.status).toBe('expired');
});
it('keeps stock and refunds unchanged until confirmed request creation/review/inspection', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.setStatus('delivered');
  setup(fixture);
  await screen.findByRole('heading', { name: 'Order snapshot' });
  await requestUnits();
  expect(fixture.progress.requests).toHaveLength(0);
  await confirm();
  await saved();
  expect(fixture.progress.requests).toHaveLength(1);
  expect(fixture.stockRestorations).toBe(0);
  await review('Return review', 'approved', 'eligible');
  await confirm();
  await saved();
  expect(fixture.progress.requests[0]?.status).toBe('approved');
  expect(fixture.stockRestorations).toBe(0);
  await review('Physical inspection', 'resellable', 'inspection_passed');
  await confirm();
  await saved();
  expect(fixture.stockRestorations).toBe(1);
  expect(fixture.progress.requests[0]?.status).toBe('refund_pending');
  expect(
    screen.queryByRole('form', { name: 'Physical inspection' }),
  ).toBeNull();
  expect(
    screen.getByText(/Allocation and queue status do not prove/),
  ).toBeVisible();
});
it('does not restock damaged goods and missing receipt stays blocked without refund', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.setStatus('delivered');
  fixture.addRequest('return', 'approved');
  setup(fixture);
  await review('Physical inspection', 'not_resellable', 'missing');
  await confirm();
  await screen.findByText(/Missing goods cannot complete/);
  expect(fixture.stockRestorations).toBe(0);
  expect(fixture.progress.requests[0]?.status).toBe('approved');
  await refresh();
  await review('Physical inspection', 'not_resellable', 'damaged');
  await confirm();
  await saved();
  expect(fixture.stockRestorations).toBe(0);
  expect(fixture.progress.requests[0]?.status).toBe('refund_pending');
});
it('pending cancellation blocks progress and full cancellation remains paid with a queued refund', async () => {
  const { fixture } = setup();
  await form('Fulfilment change');
  await requestUnits('cancellation', '2');
  await confirm();
  await saved();
  expect(
    (
      await screen.findByRole('form', { name: 'Fulfilment change' })
    ).querySelector('fieldset'),
  ).toBeDisabled();
  await review('Return review', 'approved', 'cancel_approved');
  await confirm();
  await saved();
  expect(fixture.order.status).toBe('paid');
  expect(fixture.progress.portions[0]?.status).toBe('cancelled');
  expect(fixture.stockRestorations).toBe(1);
  expect(fixture.progress.requests[0]?.status).toBe('refund_pending');
});
it('rejecting a cancellation releases its block without restoring stock', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.addRequest('cancellation');
  setup(fixture);
  await review('Return review', 'rejected', 'ineligible');
  await confirm();
  await saved();
  expect(fixture.progress.requests[0]?.status).toBe('rejected');
  expect(fixture.stockRestorations).toBe(0);
  await form('Fulfilment change');
});
it('uses a fixed same-key creation replay after lost responses with no duplicate request', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.setStatus('delivered');
  fixture.loseNext = true;
  setup(fixture);
  await screen.findByRole('heading', { name: 'Order snapshot' });
  await requestUnits();
  await confirm();
  await screen.findByText(/Further operations are locked/);
  expect(fixture.progress.requests).toHaveLength(1);
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same request' }),
  );
  await saved();
  const writes = fixture.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.progress.requests).toHaveLength(1);
});
it('locks uncertain non-idempotent transitions and recovers by reads without replay', async () => {
  const { fixture } = setup();
  fixture.loseNext = true;
  await review();
  await confirm();
  await screen.findByText(/Further operations are locked/);
  expect(
    screen.queryByRole('button', { name: 'Retry same request' }),
  ).toBeNull();
  expect(fixture.progress.portions[0]?.status).toBe('processing');
  await refresh();
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
  expect(
    (await form('Fulfilment change')).getByLabelText(/I reviewed/),
  ).not.toBeChecked();
});
it('stale confirmation cannot progress with the obsolete version', async () => {
  const { fixture } = setup();
  await review();
  fixture.setStatus('processing');
  await confirm();
  await screen.findByText(/This portion changed elsewhere/);
  expect(fixture.progress.portions[0]?.status).toBe('processing');
  expect(
    screen.getByRole('button', { name: 'Review fulfilment change' }),
  ).toBeDisabled();
  await refresh();
  expect(
    (await form('Fulfilment change')).getByLabelText('Action'),
  ).toHaveValue('ready_for_handoff');
});
it.each(['customer', 'seller', 'operations', 'finance', 'support'] as const)(
  'denies %s before private reads',
  async (role) => {
    const { fixture } = setup(undefined, path, role);
    await screen.findByRole('heading', { name: 'Access denied' });
    expect(fixture.requests).toHaveLength(0);
  },
);
it('removes private contact data on revoked administrator permission', async () => {
  const { fixture } = setup();
  await form('Fulfilment change');
  fixture.allowed = false;
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh order and progress' }),
  );
  await screen.findByText(/Administrator permission is required/);
  expect(screen.queryByText('Synthetic Buyer')).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Review fulfilment change' }),
  ).toBeNull();
});
it('does not render a mismatched order response or permit operations', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.wrongOrder = true;
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry operation data' });
  expect(screen.queryByText('Synthetic Buyer')).toBeNull();
  expect(screen.queryByRole('form', { name: 'Fulfilment change' })).toBeNull();
});
it('blocks actions when profile and progress disagree', async () => {
  setup();
  server.use(
    http.get('*/api/v1/admin/fulfilment/:id', () =>
      HttpResponse.json({
        data: {
          ...new AdminOperationsFixture().progress,
          paymentStatus: 'failed',
        },
      }),
    ),
  );
  await screen.findByText(/Order and progress do not match/);
  expect(
    (
      await screen.findByRole('form', { name: 'Fulfilment change' })
    ).querySelector('fieldset'),
  ).toBeDisabled();
});
it('waits for delayed progress before revealing any operation', async () => {
  const fixture = new AdminOperationsFixture();
  setup(fixture);
  server.use(
    http.get('*/api/v1/admin/fulfilment/:id', async () => {
      await delay(250);
      return HttpResponse.json({ data: fixture.progress });
    }),
  );
  await screen.findByText(/Loading order and progress/);
  expect(screen.queryByRole('form', { name: 'Fulfilment change' })).toBeNull();
  await form('Fulfilment change');
});
it('returns cursor and page filters persist through detail links without invented server queries', async () => {
  const fixture = new AdminOperationsFixture();
  const r = fixture.addRequest();
  fixture.listOverride = Array.from({ length: 51 }, (_, i) => ({
    ...r,
    id: `88888888-8888-4888-8888-${i.toString().padStart(12, '0')}`,
  }));
  const { router } = setup(fixture, '/admin/returns?status=requested');
  await screen.findByText(/50 requests on this page/);
  await userEvent.click(
    screen.getByRole('link', { name: 'Next returns page' }),
  );
  await screen.findByText(/1 requests on this page/);
  const link = screen.getByRole('link', { name: /Review request/ });
  expect(link).toHaveAttribute(
    'href',
    expect.stringContaining('status=requested&after='),
  );
  await userEvent.selectOptions(
    screen.getByLabelText('Status on this page'),
    'approved',
  );
  await screen.findByText(/No matching requests on this page/);
  expect(router.state.location.search).toContain('status=approved');
  expect(
    fixture.requests.every((r) =>
      [...new URL(r.url).searchParams.keys()].every((k) => k === 'after'),
    ),
  ).toBe(true);
});
it('detail validates request membership and exposes no fabricated line/evidence record', async () => {
  const fixture = new AdminOperationsFixture();
  const r = fixture.addRequest();
  setup(
    fixture,
    `/admin/returns/${r.id}?orderId=${operationalOrderId}&status=requested`,
  );
  await form('Return review');
  expect(
    screen.getByText(
      /Requested product quantities and supporting evidence are not returned/,
    ),
  ).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'Back to returns queue' }),
  ).toHaveAttribute('href', '/admin/returns?status=requested');
  expect(screen.queryByLabelText(/Requested units/)).toBeNull();
});
it('missing request membership blocks review instead of selecting another record', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.addRequest();
  setup(
    fixture,
    `/admin/returns/99999999-9999-4999-8999-999999999999?orderId=${operationalOrderId}`,
  );
  await screen.findByText(/does not belong to the selected order/);
  expect(screen.queryByRole('form', { name: 'Return review' })).toBeNull();
});
it.each([
  'STALE_RETURN_VERSION',
  'RATE_LIMITED',
  'RETURN_WINDOW_CLOSED',
  'RETURN_QUANTITY_EXCEEDED',
])('handles %s without automatic mutation retries', async (code) => {
  const fixture = new AdminOperationsFixture();
  fixture.addRequest();
  fixture.actionError = code;
  setup(fixture);
  await review('Return review');
  await confirm();
  await screen.findByText(/Further operations are locked/);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
  expect(
    screen.queryByRole('button', { name: 'Retry same request' }),
  ).toBeNull();
});
it('redacts unexpected errors and supports explicit read recovery', async () => {
  const fixture = new AdminOperationsFixture();
  fixture.readError = 'RAW_PRIVATE_MESSAGE';
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry operation data' });
  expect(screen.queryByText('RAW_PRIVATE_MESSAGE')).toBeNull();
  fixture.readError = null;
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry operation data' }),
  );
  await form('Fulfilment change');
});
it('validates strict operation bodies and exact NGN/SQL version handling', () => {
  expect(ngn(9007199254740991)).toBe('\u20a690,071,992,547,409.91');
  expect(version.parse('4294967295')).toBe(4294967295);
  for (const input of ['01', '0', '1e2', '4294967296'])
    expect(version.safeParse(input).success).toBe(false);
  expect(
    orderChange.safeParse({
      status: 'paid',
      expectedVersion: 1,
      reasonCode: 'administrative',
    }).success,
  ).toBe(false);
  expect(
    portionChange.safeParse({
      status: 'shipped',
      expectedVersion: 1,
      reasonCode: 'company_update',
      amountMinor: 1,
    }).success,
  ).toBe(false);
  expect(
    createRequest.safeParse({
      suborderId: operationalPortionId,
      kind: 'return',
      reason: 'defective',
      lines: [
        { productId: mockProduct.id, quantity: 1 },
        { productId: mockProduct.id, quantity: 1 },
      ],
    }).success,
  ).toBe(false);
});

it('locks a same-version readback with a status different from its confirmed receipt', async () => {
  const fixture = new AdminOperationsFixture();
  setup(fixture);
  server.use(
    http.get('*/api/v1/admin/fulfilment/:id', () =>
      HttpResponse.json({
        data: {
          ...fixture.progress,
          portions: fixture.progress.portions.map((p) => ({
            ...p,
            status: 'paid',
          })),
        },
      }),
    ),
  );
  await review();
  await confirm();
  await screen.findByText(/Further operations are locked/);
  expect(screen.queryByText(/Operation recorded/)).toBeNull();
  expect(fixture.progress.portions[0]?.status).toBe('processing');
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh order and progress' }),
  );
  await screen.findByText(/Further operations are locked/);
  expect(
    screen.getByRole('button', { name: 'Review fulfilment change' }),
  ).toBeDisabled();
  server.use(
    http.get('*/api/v1/admin/fulfilment/:id', () =>
      HttpResponse.json({ data: fixture.progress }),
    ),
  );
  await refresh();
  await form('Fulfilment change');
  expect(
    screen.queryByRole('button', { name: 'Retry same request' }),
  ).toBeNull();
});
