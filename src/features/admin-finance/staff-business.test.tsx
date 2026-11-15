import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import {
  StaffBusinessFixture,
  financeActorId,
  financeSellerId,
  financePayout,
  financeBank,
} from '../../test/staff-business-fixtures';
import { staffBusinessHandlers } from '../../test/staff-business-handlers';
import type { User } from '../auth/contracts';
import { querySchema, parseReport, kinds } from '../reports/contracts';
import {
  payoutCreate,
  commissionInput,
  toMinor,
  moneyInput,
} from './contracts';
import { assertReadback } from './actions';
function setup(
  fixture = new StaffBusinessFixture(),
  path = '/admin/finance',
  role: User['role'] = 'administrator',
) {
  server.use(
    ...staffBusinessHandlers(fixture),
    http.get('*/api/v1/me', () =>
      HttpResponse.json({
        data: {
          ...mockUser(role).data,
          id: role === 'finance' ? financeActorId : mockUser(role).data.id,
        },
      }),
    ),
  );
  const store = createAppStore();
  store.credentials.install(mockTokens(role));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { fixture, store, router };
}
async function review(name: string, values: Record<string, string> = {}) {
  const f = within(await screen.findByRole('form', { name }));
  await waitFor(() => expect(f.getByRole('button')).toBeEnabled());
  for (const [key, value] of Object.entries(values)) {
    const input = f.getByLabelText(key);
    if (input.tagName === 'SELECT') await userEvent.selectOptions(input, value);
    else {
      await userEvent.clear(input);
      await userEvent.type(input, value);
    }
  }
  await userEvent.click(
    f.getByLabelText(
      'I reviewed current records, provider mode and financial consequences.',
    ),
  );
  await userEvent.click(f.getByRole('button'));
  await screen.findByRole('group', { name: 'Confirm financial operation' });
}
async function confirm() {
  await userEvent.click(
    screen.getByRole('button', { name: 'Confirm financial operation' }),
  );
}
async function saved() {
  await screen.findByText(
    'Financial operation recorded. Current data has been refreshed.',
  );
}
const payoutPath = `/finance/payouts/${financePayout.id}`;
const reportQuery = {
  kind: 'sales' as const,
  provider: 'fake' as const,
  from: '2026-11-01T00:00:00Z',
  to: '2026-11-16T00:00:00Z',
};
const reportPath = '/admin/reports?' + new URLSearchParams(reportQuery);
it('renders real bounded admin payouts without invented sales/fees or approval controls', async () => {
  const { fixture } = setup();
  await screen.findByRole('link', { name: financePayout.reference });
  expect(screen.queryByRole('form', { name: 'Payout decision' })).toBeNull();
  expect(screen.queryByText(/Bank balance|Revenue growth/)).toBeNull();
  expect(fixture.requests.every((r) => r.method === 'GET')).toBe(true);
});
it('separates finance workspace from administrator-only catalogue and initiation', async () => {
  setup(undefined, '/finance', 'finance');
  await screen.findByRole('navigation', { name: 'Finance navigation' });
  await screen.findByRole('link', { name: financePayout.reference });
  expect(screen.queryByRole('link', { name: 'Request payout' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Catalogue' })).toBeNull();
});
it.each(['customer', 'seller', 'support', 'operations'] as const)(
  'denies %s private finance and reports before requests',
  async (role) => {
    const { fixture } = setup(undefined, reportPath, role);
    await screen.findByRole('heading', { name: 'Access denied' });
    expect(fixture.requests).toHaveLength(0);
  },
);
it('denies finance entry to administrator catalogue before private reads', async () => {
  const { fixture } = setup(undefined, '/admin/catalogue', 'finance');
  await screen.findByRole('heading', { name: 'Access denied' });
  expect(fixture.requests).toHaveLength(0);
});
it('requires acknowledgement/confirmation and cancellation does not write commission', async () => {
  const { fixture } = setup(undefined, '/admin/finance/commission');
  await screen.findByRole('form', { name: 'Commission change' });
  await userEvent.click(
    screen.getByRole('button', { name: 'Review commission change' }),
  );
  await screen.findByText(/Acknowledge the current financial/);
  await review('Commission change', {
    'Seller commission (basis points, 0–10000)': '1250',
  });
  expect(fixture.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel financial operation' }),
  );
  expect(screen.getByLabelText(/I reviewed current records/)).not.toBeChecked();
});
it('appends a confirmed future-order commission version and refreshes', async () => {
  const { fixture } = setup(undefined, '/admin/finance/commission');
  await review('Commission change', {
    'Seller commission (basis points, 0–10000)': '1250',
  });
  await confirm();
  await saved();
  expect(fixture.commission.version).toBe(2);
  expect(fixture.requests.find((r) => r.method === 'PUT')?.body).toEqual({
    sellerBps: 1250,
    expectedVersion: 1,
  });
  expect(screen.getByText(/Historical|existing purchases/i)).toBeVisible();
});
it('finance sees commission read-only', async () => {
  setup(undefined, '/finance/commission', 'finance');
  await screen.findByRole('heading', { name: 'Future-order commission rule' });
  expect(screen.queryByRole('form', { name: 'Commission change' })).toBeNull();
});
it('admin can inspect masked bank records but cannot approve them', async () => {
  setup(undefined, '/admin/finance/banks');
  await screen.findByText(/Account ending 4567/);
  expect(screen.queryByLabelText('Account number')).toBeNull();
  expect(
    screen.queryByRole('button', { name: /Review bank decision/ }),
  ).toBeNull();
  expect(screen.getByText(/beneficiary, not identity/)).toBeVisible();
});
it('finance approves only a current verified matching beneficiary', async () => {
  const { fixture } = setup(undefined, '/finance/banks', 'finance');
  await review('Bank decision 4567', { Decision: 'approved' });
  await confirm();
  await saved();
  expect(fixture.banks[0]?.status).toBe('approved');
  expect(fixture.requests.find((r) => r.method === 'PATCH')?.body).toEqual({
    decision: 'approved',
    expectedVersion: 2,
  });
});
it('mismatched beneficiary cannot be selected for approval and resolution is confirmed', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.banks[0]!.status = 'review';
  fixture.banks[0]!.nameMatches = false;
  setup(fixture, '/finance/banks', 'finance');
  const f = within(
    await screen.findByRole('form', { name: 'Bank decision 4567' }),
  );
  expect(
    within(f.getByLabelText('Decision')).queryByRole('option', {
      name: 'Approved',
    }),
  ).toBeNull();
  await userEvent.click(
    screen.getByRole('button', { name: 'Review beneficiary resolution 4567' }),
  );
  expect(fixture.requests.filter((r) => r.method === 'POST')).toHaveLength(0);
  await confirm();
  await saved();
  expect(fixture.banks[0]?.status).toBe('review');
});
it('creates an exact NGN payout with selected source IDs and cannot bypass bank approval', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.banks[0]!.status = 'approved';
  const { router } = setup(fixture, '/admin/finance/payouts/new');
  await review('Payout request', {
    'Seller ID': financeSellerId,
    'Amount (NGN)': '1000.01',
    'Optional portion IDs (comma or whitespace separated)':
      '99999999-9999-4999-8999-999999999999',
  });
  expect(fixture.creations.size).toBe(0);
  await confirm();
  await screen.findByRole('heading', {
    name: 'lhp_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  });
  expect(router.state.location.pathname).toContain('/payouts/aaaaaaaa');
  expect(fixture.requests.find((r) => r.method === 'POST')?.body).toEqual({
    sellerId: financeSellerId,
    amountMinor: 100001,
    suborderIds: ['99999999-9999-4999-8999-999999999999'],
  });
});
it('lost creation replays an identical key/body without reserving twice', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.banks[0]!.status = 'approved';
  fixture.loseNext = true;
  setup(fixture, '/admin/finance/payouts/new');
  await review('Payout request', {
    'Seller ID': financeSellerId,
    'Amount (NGN)': '1000',
  });
  await confirm();
  await screen.findByRole('button', { name: 'Retry same payout request' });
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh finance records' }),
  );
  await screen.findByText(/Further financial operations are locked/);
  expect(
    screen.getByRole('button', { name: 'Review payout request' }),
  ).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same payout request' }),
  );
  await screen.findByRole('heading', {
    name: 'lhp_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  });
  const writes = fixture.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[0]?.headers.get('Idempotency-Key')).toBe(
    writes[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.statement.reservedMinor).toBe('100000');
});
it('separate finance approves then explicitly reconciles the original reference', async () => {
  const { fixture } = setup(undefined, payoutPath, 'finance');
  await review('Payout decision', { Decision: 'approved' });
  await confirm();
  await saved();
  expect(fixture.payouts[0]?.submitted).toBe(false);
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Review original-reference reconciliation',
    }),
  );
  await confirm();
  await saved();
  expect(fixture.payouts[0]?.status).toBe('pending');
  expect(screen.getByText('No paid accounting recorded')).toBeVisible();
  expect(screen.queryByRole('form', { name: 'Payout decision' })).toBeNull();
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Review original-reference reconciliation',
    }),
  );
  await confirm();
  await saved();
  expect(fixture.payouts[0]?.settled).toBe(true);
  const posts = fixture.requests.filter((r) => r.method === 'POST');
  expect(
    posts.every(
      (r) =>
        new URL(r.url).pathname ===
        `/api/v1/admin/payouts/${financePayout.id}/reconcile`,
    ),
  ).toBe(true);
});
it('self approval is denied authoritatively without retrying a decision', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.selfApproval = true;
  setup(fixture, payoutPath, 'finance');
  await review('Payout decision');
  await confirm();
  await screen.findByText(/different finance user must approve/);
  expect(fixture.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
  expect(
    screen.getByRole('button', { name: 'Review payout decision' }),
  ).toBeDisabled();
});
it('stale financial decisions lock until explicit readback with a fresh acknowledgement', async () => {
  const { fixture } = setup(undefined, payoutPath, 'finance');
  await review('Payout decision');
  fixture.payouts[0]!.version++;
  await confirm();
  await screen.findByText(/Payout changed/);
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh finance records' }),
  );
  await screen.findByText(/Current finance data loaded/);
  expect(screen.getByLabelText(/I reviewed current records/)).not.toBeChecked();
});
it('preserves paid/restored accounting flags under a review status', async () => {
  const fixture = new StaffBusinessFixture();
  Object.assign(fixture.payouts[0]!, {
    status: 'review',
    submitted: true,
    settled: true,
    restored: false,
    reviewReason: 'CONTRADICTORY_PROVIDER_STATUS',
  });
  setup(fixture, payoutPath, 'finance');
  await screen.findByText('Paid accounting recorded');
  expect(screen.getByText('No accounting restoration recorded')).toBeVisible();
  expect(screen.queryByRole('form', { name: 'Payout decision' })).toBeNull();
});
it('shows exact huge statement totals and source recoveries without deriving money from a page', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.statement.grossMinor = '900719925474099312345';
  setup(fixture, `/admin/finance/earnings/${financeSellerId}`);
  await screen.findByText('\u20a69,007,199,254,740,993,123.45');
  expect(
    screen.getByText(/Ledger balance is not available payout money/),
  ).toBeVisible();
  expect(screen.queryByRole('form', { name: /Recovery decision/ })).toBeNull();
});
it('finance approves bounded recovery offsets and reads the resulting version', async () => {
  const { fixture } = setup(
    undefined,
    `/finance/earnings/${financeSellerId}`,
    'finance',
  );
  const r = fixture.statement.recoveries[0]!;
  await review(`Recovery decision ${r.id}`, {
    Decision: 'approved',
    'Approval amount (NGN)': '1000',
  });
  await confirm();
  await saved();
  expect(r.approvedMinor).toBe(100000);
  expect(r.version).toBe(2);
  expect(fixture.requests.find((req) => req.method === 'PATCH')?.body).toEqual({
    decision: 'approved',
    expectedVersion: 1,
    amountMinor: 100000,
  });
});
it.each([
  '/admin/finance/payouts/bad',
  '/admin/finance?after=',
  '/admin/finance?status=bad',
  '/admin/finance/earnings/bad',
])(
  'invalid financial links do not request private records %s',
  async (path) => {
    const { fixture } = setup(undefined, path);
    await screen.findByRole('alert');
    expect(fixture.requests).toHaveLength(0);
  },
);
it('removes masked beneficiary data after permissions are revoked', async () => {
  const { fixture } = setup(undefined, '/finance/banks', 'finance');
  await screen.findByText(/Account ending 4567/);
  fixture.allowed = false;
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh finance records' }),
  );
  await screen.findByText(/different staff permission/);
  expect(screen.queryByText(/Account ending 4567/)).toBeNull();
});
it.each(kinds)(
  'renders %s reports with server totals and documented basis',
  async (kind) => {
    const fixture = new StaffBusinessFixture();
    setup(
      fixture,
      '/admin/reports?' + new URLSearchParams({ ...reportQuery, kind }),
    );
    await screen.findByRole('heading', {
      name: `${kind[0]!.toUpperCase() + kind.slice(1)} report`,
    });
    expect(
      screen.getByText(/Server totals cover the entire matching result/),
    ).toBeVisible();
    if (kind === 'balances')
      expect(
        screen.getByText(/Current source positions observed/),
      ).toBeVisible();
    expect(fixture.requests).toHaveLength(1);
  },
);
it('preserves report totals and date/provider filters across cursor navigation', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.reportPages = true;
  const { router } = setup(fixture, reportPath);
  await screen.findByRole('link', { name: 'Next report page' });
  await userEvent.click(screen.getByRole('link', { name: 'Next report page' }));
  await screen.findByText('88888888-8888-4888-8888-000000000051');
  expect(router.state.location.search).toContain('provider=fake');
  expect(screen.getByText('51')).toBeVisible();
  expect(
    screen.getAllByText('\u20a69,007,199,254,740,993,123.45').length,
  ).toBeGreaterThan(0);
});
it.each([
  '?kind=sales&provider=all&from=2026-11-01T00:00:00Z&to=2026-11-02T00:00:00Z',
  '?kind=sales&provider=fake&from=2026-01-01T00:00:00Z&to=2026-11-02T00:00:00Z',
  '?kind=balances&provider=fake&from=2026-11-01T00:00:00Z&to=2026-11-02T00:00:00Z&after=88888888-8888-4888-8888-000000000001',
])('rejects invalid report scope %s without requests', async (query) => {
  const { fixture } = setup(undefined, '/admin/reports' + query);
  await screen.findByText(/Invalid report filters or cursor/);
  expect(fixture.requests).toHaveLength(0);
});
it('rejects mismatched report provider or malformed exact money rather than showing zero', async () => {
  setup(undefined, reportPath);
  server.use(
    http.get('*/api/v1/admin/reports/:kind', () =>
      HttpResponse.json({
        data: new StaffBusinessFixture().report({
          ...reportQuery,
          provider: 'paystack_live',
        }),
      }),
    ),
  );
  await screen.findByRole('button', { name: 'Retry report' });
  expect(screen.queryByRole('heading', { name: 'Sales report' })).toBeNull();
});
it('report overflow is explicit and never displays an incomplete current-balance total', async () => {
  const fixture = new StaffBusinessFixture();
  fixture.reportTooLarge = true;
  setup(
    fixture,
    '/admin/reports?' +
      new URLSearchParams({ ...reportQuery, kind: 'balances' }),
  );
  await screen.findByText(/5,000-position limit/);
  expect(screen.queryByText('No matching source records.')).toBeNull();
});
it('strict write/report validation preserves exact cents and prevents unsafe readback', () => {
  expect(toMinor(moneyInput.parse('1000.01'))).toBe(100001);
  expect(
    payoutCreate.safeParse({
      sellerId: financeSellerId,
      amountMinor: 100000,
      status: 'approved',
    }).success,
  ).toBe(false);
  expect(
    commissionInput.safeParse({ sellerBps: 10001, expectedVersion: 1 }).success,
  ).toBe(false);
  expect(
    querySchema.safeParse({ ...reportQuery, to: reportQuery.from }).success,
  ).toBe(false);
  expect(
    parseReport(
      {
        data: {
          ...new StaffBusinessFixture().report(reportQuery),
          provider: 'paystack_live',
        },
      },
      reportQuery,
    ),
  ).toBeUndefined();
  expect(() =>
    assertReadback(
      [
        {
          record: 'payout',
          id: financePayout.id,
          version: 3,
          status: 'approved',
        },
      ],
      [
        {
          record: 'payout',
          id: financePayout.id,
          version: 2,
          status: 'approved',
        },
      ],
    ),
  ).toThrow();
  expect(() =>
    assertReadback(
      [{ record: 'bank', id: financeBank.id, version: 2, status: 'approved' }],
      [{ record: 'bank', id: financeBank.id, version: 2, status: 'review' }],
    ),
  ).toThrow();
});
