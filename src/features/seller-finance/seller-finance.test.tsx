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
  SellerFinanceFixture,
  financeBank,
  financePayout,
} from '../../test/seller-finance-fixtures';
import { sellerFinanceHandlers } from '../../test/seller-finance-handlers';
import { bankInputSchema, formatMoney, statementSchema } from './contracts';

const bankPath = '/seller/settings/payment';
const payoutPath = `/seller/payouts/${financePayout.id}`;
function setup(
  fixture = new SellerFinanceFixture(),
  path = '/seller/earnings',
) {
  server.use(...sellerFinanceHandlers(fixture));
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
async function enabledButton(name: string) {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}
async function bankFields() {
  const input = await screen.findByLabelText('Bank code');
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.type(input, '058');
  await userEvent.type(screen.getByLabelText('Account number'), '0001234567');
  await userEvent.type(
    screen.getByLabelText('Account name'),
    'Synthetic Seller',
  );
}
async function reviewBank() {
  await bankFields();
  await userEvent.click(await enabledButton('Review account submission'));
  await screen.findByRole('group', { name: 'Confirm payout account' });
}
it('formats aggregate money exactly beyond Number precision and preserves negative minor units', () => {
  expect(formatMoney('900719925474099312345')).toBe(
    '₦9,007,199,254,740,993,123.45',
  );
  expect(formatMoney('-1')).toBe('-₦0.01');
  expect(formatMoney('0')).toBe('₦0.00');
  expect(formatMoney(100001)).toBe('₦1,000.01');
});
it('shows actual overview balances without invented dashboard totals or trend charts', async () => {
  const { fixture } = setup(undefined, '/seller');
  await screen.findByRole('heading', { name: 'Earnings overview' });
  expect(screen.getByText('₦45,000.00')).toBeVisible();
  expect(screen.getByText('₦22,500.00')).toBeVisible();
  expect(screen.getByText(/Simulated records/)).toBeVisible();
  expect(
    screen.queryByText(/Orders this month|Active products|Sales overview/),
  ).toBeNull();
  expect(fixture.requests).toHaveLength(1);
  expect(new URL(fixture.requests[0]!.url).pathname).toBe(
    '/api/v1/seller/earnings',
  );
});
it('keeps exact global balances separate from negative, paginated ledger movements', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.statement.grossMinor = '900719925474099312345';
  fixture.statement.entries[0]!.sellerDeltaMinor = '-1';
  const { router } = setup(fixture);
  await screen.findByText('₦9,007,199,254,740,993,123.45');
  expect(screen.getByText('-₦0.01')).toBeVisible();
  const after = fixture.statement.entries[0]!.id;
  await router.navigate(`/seller/earnings?after=${after}`);
  await screen.findByText('No ledger entries on this page.');
  expect(screen.getByText('₦9,007,199,254,740,993,123.45')).toBeVisible();
  expect(fixture.requests.at(-1)?.url).toContain(`after=${after}`);
});
it('does not accept unsafe numeric aggregate totals or noncanonical decimal strings', () => {
  const fixture = new SellerFinanceFixture();
  for (const grossMinor of [42, '', '1.2', '1e4', ' 12 ', '-1', '01']) {
    expect(
      statementSchema.safeParse({ ...fixture.statement, grossMinor }).success,
    ).toBe(false);
  }
});
it('shows source positions and recovery offsets without offering finance decisions', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.statement.recoveries = [
    {
      id: financeBank.id,
      refundId: financePayout.id,
      targetMinor: 200000,
      approvedMinor: 100000,
      appliedMinor: 50000,
      version: 2,
    },
  ];
  setup(fixture);
  await screen.findByRole('heading', { name: 'Recovery records' });
  expect(screen.getByText('Finance-approved offset')).toBeVisible();
  expect(
    screen.queryByRole('button', {
      name: /approve recovery|pay now|withdraw/i,
    }),
  ).toBeNull();
  await userEvent.click(screen.getByText(/Statement portion balances/));
  expect(
    screen.getByText('Eligible under current finance rules'),
  ).toBeVisible();
});
it('rejects a statement for another seller without showing financial amounts', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.statement.sellerId = financePayout.id;
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry finance data' });
  expect(screen.queryByText('₦45,000.00')).toBeNull();
});
it('rejects an invalid statement projection rather than displaying zero balances', async () => {
  setup();
  server.use(
    http.get('*/api/v1/seller/earnings', () =>
      HttpResponse.json({
        data: {
          ...new SellerFinanceFixture().statement,
          availableMinor: 4500000,
        },
      }),
    ),
  );
  await screen.findByRole('button', { name: 'Retry finance data' });
  expect(
    screen.queryByRole('heading', { name: 'Statement balances' }),
  ).toBeNull();
});
it.each(['PAYOUTS_NOT_CONFIGURED', 'LEDGER_INCONSISTENT', 'RATE_LIMITED'])(
  'handles %s without fake totals and recovers on explicit refresh',
  async (code) => {
    const fixture = new SellerFinanceFixture();
    fixture.readError = code;
    setup(fixture);
    await screen.findByRole('button', { name: 'Retry finance data' });
    expect(screen.queryByText('₦0.00')).toBeNull();
    fixture.readError = null;
    await userEvent.click(await enabledButton('Retry finance data'));
    await screen.findByRole('heading', { name: 'Statement balances' });
  },
);
it.each([
  '/seller/earnings?after=invalid',
  '/seller/payouts?after=invalid',
  '/seller/payouts/not-a-uuid',
])('does not request invalid finance links %s', async (path) => {
  const { fixture } = setup(undefined, path);
  await screen.findByRole('alert');
  expect(fixture.requests).toHaveLength(0);
});
it('keeps payout pagination and detail back links tied to the current page', async () => {
  const after = '11111111-1111-4111-8111-111111111111';
  const { fixture } = setup(undefined, `/seller/payouts?after=${after}`);
  await userEvent.click(
    await screen.findByRole('link', { name: financePayout.reference }),
  );
  await screen.findByRole('heading', { name: 'Payout record' });
  expect(
    screen.getByRole('navigation', { name: 'Breadcrumb' }),
  ).toHaveTextContent('Payments');
  expect(
    within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole(
      'link',
      { name: 'Payments' },
    ),
  ).toHaveAttribute('href', `/seller/payouts?after=${after}`);
  expect(
    fixture.requests.some((request) =>
      request.url.endsWith(`/payouts/${financePayout.id}`),
    ),
  ).toBe(true);
});
it.each(['fake', 'paystack_test', 'paystack_live'] as const)(
  'labels %s payout records and never offers transfer mutations',
  async (provider) => {
    const fixture = new SellerFinanceFixture();
    fixture.payouts[0]!.provider = provider;
    setup(fixture, payoutPath);
    await screen.findByRole('heading', { name: 'Payout record' });
    expect(
      screen.queryByRole('button', {
        name: /approve|reconcile|send transfer|withdraw/i,
      }),
    ).toBeNull();
    expect(screen.getByText('Status: Pending')).toBeVisible();
    expect(screen.queryByText('not displayed')).toBeNull();
    expect(fixture.requests.every((request) => request.method === 'GET')).toBe(
      true,
    );
  },
);
it('preserves paid accounting when a payout is in review and restoration after reversal', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.payouts[0]!.status = 'review';
  fixture.payouts[0]!.settled = true;
  fixture.payouts[0]!.reviewReason = 'PROVIDER_STATUS_REVIEW';
  setup(fixture, payoutPath);
  await screen.findByText('Status: Review');
  expect(screen.getByText('Paid accounting recorded')).toBeVisible();
  expect(screen.getByText(/Provider status needs investigation/)).toBeVisible();
  fixture.payouts[0]!.status = 'reversed';
  fixture.payouts[0]!.restored = true;
  await userEvent.click(await enabledButton('Refresh payout status'));
  await screen.findByText('Status: Reversed');
  expect(screen.getByText(/Accounting restoration recorded/)).toBeVisible();
});
it.each(['/seller/payouts', payoutPath])(
  'rejects foreign payout data at %s',
  async (path) => {
    const fixture = new SellerFinanceFixture();
    fixture.payouts[0]!.sellerId = financeBank.id;
    setup(fixture, path);
    await screen.findByRole('button', { name: 'Retry finance data' });
    expect(screen.queryByText(financePayout.reference)).toBeNull();
  },
);
it('displays explicit empty earnings and payout states', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.payouts = [];
  fixture.statement.entries = [];
  const { router } = setup(fixture);
  await screen.findByText('No ledger entries on this page.');
  await router.navigate('/seller/payouts');
  await screen.findByText('No payouts on this page.');
});
it('requires masked confirmation before submitting bank details and supports cancelling the review', async () => {
  const { fixture } = setup(undefined, bankPath);
  await reviewBank();
  const review = screen.getByRole('group', { name: 'Confirm payout account' });
  expect(review).toHaveTextContent('Account ending 4567');
  expect(review).not.toHaveTextContent('0001234567');
  expect(fixture.requests.some((request) => request.method === 'POST')).toBe(
    false,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Keep current account' }),
  );
  expect(
    screen.queryByRole('group', { name: 'Confirm payout account' }),
  ).toBeNull();
});
it('submits exact bank fields, preserves leading zeros and clears transient mutation arguments', async () => {
  const { fixture, store } = setup(undefined, bankPath);
  await reviewBank();
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByText(/Account submission recorded/);
  const request = fixture.requests.find((request) => request.method === 'POST');
  expect(request?.body).toEqual({
    bankCode: '058',
    accountNumber: '0001234567',
    accountName: 'Synthetic Seller',
  });
  expect(request?.headers.get('Idempotency-Key')).toMatch(
    /^[A-Za-z0-9_-]{8,80}$/,
  );
  expect(screen.getByText('••••••4567')).toBeVisible();
  expect(screen.getByText('Status: Verified')).toBeVisible();
  expect(
    screen.getByText(/Finance approval has not been granted/),
  ).toBeVisible();
  expect(screen.getByLabelText('Account number')).toHaveValue('');
  expect(JSON.stringify(store.getState())).not.toContain('0001234567');
});
it('retries an uncertain bank submission with the identical key/body without replacing twice', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.loseNext = true;
  setup(fixture, bankPath);
  await reviewBank();
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByRole('group', { name: 'Recover account submission' });
  expect(
    screen.getByRole('button', { name: 'Discard saved retry after review' }),
  ).toBeDisabled();
  await userEvent.click(await enabledButton('Retry same account submission'));
  await screen.findByText(/Account submission recorded/);
  const posts = fixture.requests.filter((request) => request.method === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0]?.body).toEqual(posts[1]?.body);
  expect(posts[0]?.headers.get('Idempotency-Key')).toBe(
    posts[1]?.headers.get('Idempotency-Key'),
  );
  expect(fixture.bankWrites).toBe(1);
});
it('does not overwrite a newer bank when an earlier uncertain request is replayed', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.loseNext = true;
  setup(fixture, bankPath);
  await reviewBank();
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByRole('group', { name: 'Recover account submission' });
  fixture.banks[0]!.current = false;
  fixture.banks.push({
    ...financeBank,
    id: financePayout.id,
    lastFour: '9999',
  });
  await userEvent.click(await enabledButton('Retry same account submission'));
  await screen.findByText(
    'This earlier submission is no longer current. Review the current payout account above.',
  );
  expect(screen.getByText('••••••9999')).toBeVisible();
  expect(fixture.bankWrites).toBe(1);
});
it('does not offer to replay an accepted submission when only its subsequent read fails', async () => {
  const { fixture } = setup(undefined, bankPath);
  await reviewBank();
  server.use(
    http.get('*/api/v1/seller/bank', () =>
      HttpResponse.json({ error: { code: 'INTERNAL_ERROR' } }, { status: 500 }),
    ),
  );
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByText(
    'The account submission was recorded, but the current account could not be refreshed. Refresh the account before making another change.',
  );
  expect(
    screen.queryByRole('button', { name: 'Retry same account submission' }),
  ).toBeNull();
  expect(fixture.bankWrites).toBe(1);
});
it('allows discarding an uncertain saved retry only after refreshing and reviewing the account', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.loseNext = true;
  setup(fixture, bankPath);
  await reviewBank();
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByRole('group', { name: 'Recover account submission' });
  await userEvent.click(await enabledButton('Refresh account'));
  await screen.findByText(/Current payout account refreshed/);
  await userEvent.click(
    await enabledButton('Discard saved retry after review'),
  );
  await screen.findByText(/Saved retry discarded/);
  expect(
    fixture.requests.filter((request) => request.method === 'POST'),
  ).toHaveLength(1);
});
it('shows name-mismatch review without claiming bank approval or identity verification', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.bankReview = true;
  setup(fixture, bankPath);
  await reviewBank();
  await userEvent.click(await enabledButton('Confirm account submission'));
  await screen.findByText('Status: Review');
  expect(screen.getByText('Not confirmed')).toBeVisible();
  expect(screen.getByText('Different Synthetic Beneficiary')).toBeVisible();
  expect(
    screen.getByText(/Finance approval has not been granted/),
  ).toBeVisible();
});
it('rejects foreign bank projections and blocks a new submission when the current account cannot be read', async () => {
  const fixture = new SellerFinanceFixture();
  fixture.banks = [{ ...financeBank, sellerId: financePayout.id }];
  setup(fixture, bankPath);
  await screen.findByRole('button', { name: 'Retry finance data' });
  expect(screen.queryByText('••••••4567')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Review account submission' }),
  ).toBeDisabled();
});
it('validates bank codes and account numbers without coercing leading zeros or collecting identity', async () => {
  expect(
    bankInputSchema.safeParse({
      bankCode: 'GTB',
      accountNumber: '0001234567',
      accountName: 'Synthetic Seller',
    }).success,
  ).toBe(false);
  expect(
    bankInputSchema.safeParse({
      bankCode: '058',
      accountNumber: '123456789',
      accountName: 'Synthetic Seller',
    }).success,
  ).toBe(false);
  expect(
    bankInputSchema.safeParse({
      bankCode: '058',
      accountNumber: '0001234567',
      accountName: 'Synthetic Seller',
      identityNumber: 'not allowed',
    }).success,
  ).toBe(false);
  const { fixture } = setup(undefined, bankPath);
  await userEvent.click(await enabledButton('Review account submission'));
  await screen.findByText('Enter a bank code of 3 to 12 digits.');
  expect(fixture.requests.some((request) => request.method === 'POST')).toBe(
    false,
  );
});
it('denies finance reads after seller suspension without exposing old balances', async () => {
  const { fixture } = setup();
  await screen.findByRole('heading', { name: 'Statement balances' });
  fixture.approved = false;
  await userEvent.click(await enabledButton('Refresh earnings'));
  await screen.findByText(/Seller approval is required/);
  expect(screen.queryByText('₦45,000.00')).toBeNull();
});
