import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { delay, http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import {
  AdminSellersFixture,
  adminSeller,
  adminActorId,
} from '../../test/admin-sellers-fixtures';
import { adminSellersHandlers } from '../../test/admin-sellers-handlers';
import { catalogueApi } from '../catalogue/api';
import { mockProduct } from '../../test/catalogue-fixtures';
import { decisionSchema, responseVersion } from './contracts';
import type { Decision } from './contracts';
import type { User } from '../auth/contracts';
const detailPath = `/admin/sellers/${adminSeller.id}`;
function setup(
  fixture = new AdminSellersFixture(),
  path = '/admin/sellers',
  role: User['role'] = 'administrator',
) {
  server.use(
    ...adminSellersHandlers(fixture),
    http.get('*/api/v1/me', () => HttpResponse.json(mockUser(role))),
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
async function enabledButton(name: string) {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}
async function review(status?: Decision['status'], reason = 'manual_review') {
  await enabledButton('Review decision');
  if (status)
    await userEvent.selectOptions(screen.getByLabelText('Decision'), status);
  await userEvent.selectOptions(
    screen.getByLabelText('Decision reason'),
    reason,
  );
  await userEvent.click(
    screen.getByLabelText(
      'I reviewed the current application and decision history.',
    ),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Review decision' }),
  );
  await screen.findByRole('group', { name: 'Confirm marketplace decision' });
}
async function confirm() {
  await userEvent.click(await enabledButton('Confirm decision'));
}
it('shows page-limited dashboard counts without financial or identity metrics', async () => {
  const { fixture } = setup(undefined, '/admin');
  await screen.findByRole('heading', { name: 'Seller application snapshot' });
  expect(
    screen.getByRole('region', { name: 'Application page counts' }),
  ).toHaveTextContent('Pending1');
  expect(screen.getByText(/first returned page/)).toBeVisible();
  expect(
    screen.queryByText(/Paid sales|Products sold|Identity verified/),
  ).toBeNull();
  expect(
    fixture.requests.every(
      (request) => new URL(request.url).pathname === '/api/v1/admin/sellers',
    ),
  ).toBe(true);
});
it('uses URL status filters only on the returned page and preserves queue All statuses navigation', async () => {
  const fixture = new AdminSellersFixture();
  fixture.applyDecision(adminSeller.id, 'approved');
  const { router } = setup(fixture, '/admin/verification');
  await screen.findByText(/No matching applications on this page/);
  await userEvent.selectOptions(
    screen.getByLabelText('Status on this page'),
    'all',
  );
  expect(router.state.location.search).toBe('?status=all');
  await screen.findByRole('link', { name: adminSeller.displayName });
  expect(
    fixture.requests.every(
      (request) => !new URL(request.url).searchParams.has('status'),
    ),
  ).toBe(true);
  await router.navigate(-1);
  await screen.findByText(/No matching applications on this page/);
});
it('keeps a later-page cursor and review path through detail navigation', async () => {
  const after = '22222222-2222-4222-8222-222222222222';
  const { fixture } = setup(undefined, `/admin/verification?after=${after}`);
  await userEvent.click(
    await screen.findByRole('link', { name: adminSeller.displayName }),
  );
  await screen.findByRole('heading', { name: adminSeller.displayName });
  expect(
    await screen.findByRole('link', { name: 'Back to applications' }),
  ).toHaveAttribute('href', `/admin/verification?after=${after}`);
  await enabledButton('Review decision');
  expect(fixture.requests[0]?.url).toContain(`after=${after}`);
});
it.each([
  '/admin/sellers?after=invalid',
  '/admin/sellers?after=',
  '/admin/sellers?status=unknown',
  '/admin/verification?after=invalid',
  '/admin/sellers/not-an-id',
  '/admin/sellers/' + adminSeller.id + '?after=invalid',
])('does not fetch invalid links %s', async (path) => {
  const { fixture } = setup(undefined, path);
  await screen.findByRole('alert');
  expect(fixture.requests).toHaveLength(0);
});
it('renders only verified detail fields and keeps identity review unavailable', async () => {
  const { fixture } = setup(undefined, detailPath);
  await screen.findByRole('heading', { name: adminSeller.displayName });
  expect(screen.getByText(adminSeller.phone)).toBeVisible();
  expect(screen.getByText('Business name (self-declared)')).toBeVisible();
  expect(
    screen.getByText('Not started — identity is not verified.'),
  ).toBeVisible();
  expect(
    screen.queryByLabelText(/NIN|BVN|Identity document|Internal review note/i),
  ).toBeNull();
  expect(
    fixture.requests.every((request) =>
      new URL(request.url).pathname.startsWith('/api/v1/admin/sellers/'),
    ),
  ).toBe(true);
});
it('requires application/history acknowledgement and confirmation before any decision', async () => {
  const { fixture } = setup(undefined, detailPath);
  await userEvent.click(await enabledButton('Review decision'));
  await screen.findByText(
    'Confirm you reviewed the application and decision history.',
  );
  expect(fixture.requests.some((request) => request.method === 'PATCH')).toBe(
    false,
  );
  await userEvent.click(
    screen.getByLabelText(
      'I reviewed the current application and decision history.',
    ),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Review decision' }),
  );
  await screen.findByRole('group', { name: 'Confirm marketplace decision' });
  expect(fixture.requests.some((request) => request.method === 'PATCH')).toBe(
    false,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel decision' }),
  );
  expect(
    screen.getByLabelText(
      'I reviewed the current application and decision history.',
    ),
  ).not.toBeChecked();
});
it('applies only allowed versioned transitions with a structured audit and no identity or role grant', async () => {
  const { fixture } = setup(undefined, detailPath);
  const targets: Decision['status'][] = [
    'approved',
    'suspended',
    'approved',
    'suspended',
    'rejected',
  ];
  for (const [index, status] of targets.entries()) {
    await review(
      status,
      status === 'suspended' ? 'policy_violation' : 'manual_review',
    );
    await confirm();
    await screen.findByText(
      'Decision saved. The current application and audit history have been refreshed.',
    );
    expect(
      fixture.requests.filter((request) => request.method === 'PATCH').at(-1)
        ?.body,
    ).toEqual({
      status,
      expectedVersion: index + 1,
      reasonCode: status === 'suspended' ? 'policy_violation' : 'manual_review',
    });
  }
  await screen.findByText(/Rejected applications cannot be reopened/);
  expect(fixture.histories.get(adminSeller.id)).toHaveLength(5);
  expect(fixture.sellers[0]?.identityStatus).toBe('not_started');
  expect(
    screen.getByText('Not started — identity is not verified.'),
  ).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
});
it('rejects an application with the selected reason and records the real actor and timestamp', async () => {
  const { fixture } = setup(undefined, detailPath);
  await review('rejected', 'incomplete_profile');
  await confirm();
  await screen.findByText(
    'Decision saved. The current application and audit history have been refreshed.',
  );
  const audit = fixture.histories.get(adminSeller.id)!;
  expect(audit[0]?.actorId).toBe(adminActorId);
  expect(screen.getByText(`Actor ID: ${adminActorId}`)).toBeVisible();
  expect(document.querySelector('time')).toHaveAttribute(
    'datetime',
    audit[0]?.createdAt,
  );
});
it('locks a stale decision until both current application and audit are reviewed again', async () => {
  const { fixture } = setup(undefined, detailPath);
  await review();
  fixture.applyDecision(
    adminSeller.id,
    'approved',
    'manual_review',
    '22222222-2222-4222-8222-222222222222',
  );
  await confirm();
  await screen.findByText(/This application changed elsewhere/);
  expect(
    screen.getByRole('button', { name: 'Review decision' }),
  ).toBeDisabled();
  expect(
    fixture.requests.filter((request) => request.method === 'PATCH'),
  ).toHaveLength(1);
  await userEvent.click(await enabledButton('Refresh application and history'));
  await screen.findByText(/Current application and history loaded/);
  expect(await enabledButton('Review decision')).toBeEnabled();
  expect(
    screen.getByLabelText(
      'I reviewed the current application and decision history.',
    ),
  ).not.toBeChecked();
  expect(screen.getByLabelText('Decision')).toHaveValue('suspended');
});
it('reconciles an uncertain committed decision by reads without repeating its audit effect', async () => {
  const { fixture } = setup(undefined, detailPath);
  fixture.loseNext = true;
  await review();
  await confirm();
  await screen.findByText(/Further decisions are locked/);
  expect(fixture.sellers[0]?.status).toBe('approved');
  expect(fixture.histories.get(adminSeller.id)).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /Retry.*decision/ })).toBeNull();
  await userEvent.click(await enabledButton('Refresh application and history'));
  await screen.findByText(/Current application and history loaded/);
  expect(await enabledButton('Review decision')).toBeEnabled();
  expect(
    fixture.requests.filter((request) => request.method === 'PATCH'),
  ).toHaveLength(1);
});
it('does not allow self-decisions for an administrator’s own seller application', async () => {
  const fixture = new AdminSellersFixture();
  fixture.sellers[0]!.userId = adminActorId;
  setup(fixture, detailPath);
  await screen.findByText('You cannot decide your own seller application.');
  expect(screen.queryByRole('button', { name: 'Review decision' })).toBeNull();
  expect(fixture.requests.some((request) => request.method === 'PATCH')).toBe(
    false,
  );
});
it.each(['customer', 'seller', 'finance', 'operations', 'support'] as const)(
  'denies %s access before seller-management requests',
  async (role) => {
    const { fixture } = setup(undefined, detailPath, role);
    await screen.findByRole('heading', { name: 'Access denied' });
    expect(fixture.requests).toHaveLength(0);
  },
);
it('hides private data after administrator permission is revoked', async () => {
  const { fixture } = setup(undefined, detailPath);
  await enabledButton('Review decision');
  fixture.allowed = false;
  await userEvent.click(await enabledButton('Refresh application and history'));
  await screen.findByText(/Administrator permission is required/);
  expect(screen.queryByText(adminSeller.phone)).toBeNull();
});
it('hides private application data when the audit read loses administrator permission', async () => {
  const fixture = new AdminSellersFixture();
  fixture.auditError = 'FORBIDDEN';
  setup(fixture, detailPath);
  await screen.findByText(/Administrator permission is required/);
  expect(screen.queryByText(adminSeller.phone)).toBeNull();
});
it('blocks decisions when history is missing or at a different version', async () => {
  const fixture = new AdminSellersFixture();
  fixture.applyDecision(adminSeller.id, 'approved');
  fixture.histories.clear();
  setup(fixture, detailPath);
  await screen.findByText(/application and decision history do not match/);
  expect(
    screen.getByRole('button', { name: 'Review decision' }),
  ).toBeDisabled();
});
it('waits for a delayed audit before enabling review', async () => {
  setup(undefined, detailPath);
  server.use(
    http.get('*/api/v1/admin/sellers/:id/decisions', async () => {
      await delay(250);
      return HttpResponse.json({ data: [] });
    }),
  );
  await screen.findByRole('heading', { name: adminSeller.displayName });
  expect(
    screen.getByRole('button', { name: 'Review decision' }),
  ).toBeDisabled();
  await enabledButton('Review decision');
});
it('keeps decisions locked on audit failure while allowing a read recovery', async () => {
  const fixture = new AdminSellersFixture();
  fixture.auditError = 'INTERNAL_ERROR';
  setup(fixture, detailPath);
  await screen.findByText(/Decision history must load/);
  expect(
    screen.getByRole('button', { name: 'Review decision' }),
  ).toBeDisabled();
  fixture.auditError = null;
  await userEvent.click(await enabledButton('Refresh application and history'));
  await screen.findByText(/Current application and history loaded/);
  expect(await enabledButton('Review decision')).toBeEnabled();
});
it.each([
  'INVALID_SELLER_TRANSITION',
  'RATE_LIMITED',
  'SELF_APPROVAL_FORBIDDEN',
])('handles %s without an automatic mutation retry', async (code) => {
  const fixture = new AdminSellersFixture();
  fixture.actionError = code;
  setup(fixture, detailPath);
  await review();
  await confirm();
  await screen.findByText(/Further decisions are locked/);
  expect(
    fixture.requests.filter((request) => request.method === 'PATCH'),
  ).toHaveLength(1);
  expect(fixture.histories.get(adminSeller.id)).toBeUndefined();
});
it('rejects a successful decision receipt for a different application', async () => {
  const fixture = new AdminSellersFixture();
  fixture.invalidReceipt = true;
  setup(fixture, detailPath);
  await review();
  await confirm();
  await screen.findByText(/Further decisions are locked/);
  expect(
    screen.getByRole('button', { name: 'Review decision' }),
  ).toBeDisabled();
});
it('rejects a mismatched detail and never displays its contact data', async () => {
  setup(undefined, detailPath);
  server.use(
    http.get('*/api/v1/admin/sellers/:id', () =>
      HttpResponse.json({
        data: {
          ...adminSeller,
          id: adminSeller.userId,
          displayName: 'Other synthetic application',
        },
      }),
    ),
  );
  await screen.findByRole('button', { name: 'Retry application data' });
  expect(screen.queryByText('Other synthetic application')).toBeNull();
  expect(screen.queryByText(adminSeller.phone)).toBeNull();
});
it('renders arbitrary application names as escaped text', async () => {
  const fixture = new AdminSellersFixture();
  fixture.sellers[0]!.displayName = '<img src=x onerror=alert(1)>';
  setup(fixture);
  await screen.findByRole('link', { name: '<img src=x onerror=alert(1)>' });
  expect(document.querySelector('[onerror]')).toBeNull();
});
it('invalidates active public catalogue data after seller suspension', async () => {
  const fixture = new AdminSellersFixture();
  fixture.applyDecision(adminSeller.id, 'approved');
  server.use(
    http.get('*/api/v1/products', () =>
      HttpResponse.json({
        data: {
          items:
            fixture.sellers[0]!.status === 'approved'
              ? [
                  {
                    ...mockProduct,
                    ownerType: 'seller',
                    sellerId: adminSeller.id,
                  },
                ]
              : [],
          page: 1,
          limit: 12,
          hasMore: false,
        },
      }),
    ),
  );
  const { store } = setup(fixture, detailPath);
  const args = { page: 1, limit: 12, sort: 'newest' as const };
  const subscription = store.dispatch(
    catalogueApi.endpoints.products.initiate(args),
  );
  expect((await subscription.unwrap()).items).toHaveLength(1);
  await review('suspended', 'policy_violation');
  await confirm();
  await screen.findByText(
    'Decision saved. The current application and audit history have been refreshed.',
  );
  await waitFor(async () =>
    expect(
      (
        await store
          .dispatch(
            catalogueApi.endpoints.products.initiate(args, {
              subscribe: false,
            }),
          )
          .unwrap()
      ).items,
    ).toHaveLength(0),
  );
  subscription.unsubscribe();
});
it('accepts bounded numeric or decimal versions but rejects identity and free-text decision injection', () => {
  expect(responseVersion.parse('4294967295')).toBe(4294967295);
  for (const version of ['0', '01', '1.2', '1e2', '4294967296', ' 1 ', true])
    expect(responseVersion.safeParse(version).success).toBe(false);
  expect(
    decisionSchema.safeParse({
      status: 'approved',
      expectedVersion: 1,
      reasonCode: 'manual_review',
      identityVerified: true,
    }).success,
  ).toBe(false);
  expect(
    decisionSchema.safeParse({
      status: 'approved',
      expectedVersion: 1,
      reasonCode: 'manual_review',
      note: 'private identity details',
    }).success,
  ).toBe(false);
});
it('shows empty and recoverable list-error states without fabricated counts', async () => {
  const fixture = new AdminSellersFixture();
  fixture.readError = 'INTERNAL_ERROR';
  setup(fixture);
  await screen.findByRole('button', { name: 'Retry application data' });
  expect(
    screen.queryByRole('region', { name: 'Application page counts' }),
  ).toBeNull();
  fixture.readError = null;
  fixture.sellers = [];
  await userEvent.click(await enabledButton('Retry application data'));
  await screen.findByText('No seller applications on this page.');
});
