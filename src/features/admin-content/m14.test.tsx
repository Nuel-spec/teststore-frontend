import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens, mockUser } from '../../test/auth-fixtures';
import { M14Fixture, m14Ids } from '../../test/m14-fixtures';
import { m14Handlers } from '../../test/m14-handlers';
import type { User } from '../auth/contracts';
function setup(
  path = '/admin/content',
  f = new M14Fixture(),
  role: User['role'] = 'administrator',
) {
  server.use(
    ...m14Handlers(f),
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
  return { f, store, router };
}
async function review(name: string, values: Record<string, string> = {}) {
  const f = within(await screen.findByRole('form', { name }));
  await waitFor(() => expect(f.getByRole('button')).toBeEnabled());
  for (const [label, value] of Object.entries(values)) {
    const control = f.queryByRole('combobox', { name: label });
    if (control) await userEvent.selectOptions(control, value);
    else {
      const input = f.getByLabelText(label, { exact: true });
      await userEvent.clear(input);
      await userEvent.type(input, value);
    }
  }
  const check = f.queryByRole('checkbox');
  if (check) await userEvent.click(check);
  await userEvent.click(f.getByRole('button'));
}
async function confirm() {
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Confirm content operation',
    }),
  );
}
async function saved() {
  await screen.findByText('Operation recorded. Current records refreshed.');
}
const supportPath = `/admin/support/${m14Ids.thread}`;
it('shared queue reads other owners without owner-side assumptions', async () => {
  const { f } = setup('/admin/support');
  await screen.findByRole('link', { name: 'Synthetic support question' });
  expect(f.threads[0]?.ownerId).not.toBe(m14Ids.actor);
  expect(f.requests.every((r) => r.method === 'GET')).toBe(true);
});
it('support has a separate workspace and cannot see administrator tools', async () => {
  setup('/staff/support', undefined, 'support');
  await screen.findByRole('navigation', { name: 'Support navigation' });
  await screen.findByRole('link', { name: 'Synthetic support question' });
  expect(screen.queryByRole('link', { name: 'Campaigns' })).toBeNull();
});
it.each(['customer', 'seller', 'finance', 'operations'] as const)(
  'denies %s staff queue before private requests',
  async (role) => {
    const { f } = setup('/admin/support', undefined, role);
    await screen.findByRole('heading', { name: 'Access denied' });
    expect(f.requests).toHaveLength(0);
  },
);
it('denies support access to marketing', async () => {
  const { f } = setup('/admin/content/campaigns', undefined, 'support');
  await screen.findByRole('heading', { name: 'Access denied' });
  expect(f.requests).toHaveLength(0);
});
it('requires acknowledgement and cancel sends no banner mutation', async () => {
  const { f } = setup();
  await screen.findByRole('heading', { name: 'Homepage banners' });
  await review('Banner creation', {
    'Banner title': 'Synthetic new banner',
    'Banner text': 'New plain content.',
    'Existing product image ID': m14Ids.image,
    'Target ID': m14Ids.product,
  });
  await screen.findByRole('group', { name: 'Confirm content operation' });
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel operation' }),
  );
  expect(f.requests.some((r) => r.method === 'POST')).toBe(false);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});
it('creates plain banner content with exact UTC bounds and records the receipt', async () => {
  const { f } = setup();
  await review('Banner creation', {
    'Banner title': 'Synthetic new banner',
    'Banner text': 'New plain content.',
    'Existing product image ID': m14Ids.image,
    'Target ID': m14Ids.product,
  });
  await confirm();
  await saved();
  expect(f.banners).toHaveLength(2);
  expect(f.banners[1]?.status).toBe('draft');
  expect(f.requests.find((r) => r.method === 'POST')?.body).toEqual(
    expect.objectContaining({ startsAt: null, endsAt: null }),
  );
});
it('stale banner replacement locks until refresh', async () => {
  const { f } = setup(`/admin/content?edit=${m14Ids.banner}`);
  await review('Banner replacement');
  f.banners[0]!.version++;
  await confirm();
  await screen.findByText(/Banner changed/);
  expect(
    screen.getByRole('button', { name: 'Review banner replacement' }),
  ).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Refresh current records',
    }),
  );
  await screen.findByText(/Current records loaded/);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});
it('invalid schedule and HTML are rejected before banner writes', async () => {
  const { f } = setup();
  await review('Banner creation', {
    'Banner title': '<script>',
    'Banner text': 'Plain',
    'Existing product image ID': m14Ids.image,
    'Target ID': m14Ids.product,
  });
  await screen.findByRole('alert');
  expect(f.requests.some((r) => r.method === 'POST')).toBe(false);
});
it('moderates a negative appropriate review without a positivity gate', async () => {
  const { f } = setup('/admin/content/reviews');
  await review(`Moderation ${m14Ids.review}`);
  await confirm();
  await saved();
  expect(f.reviews[0]?.rating).toBe(1);
  expect(f.reviews[0]?.status).toBe('approved');
});
it('reject requires a real rejection reason', async () => {
  const { f } = setup('/admin/content/reviews');
  await review(`Moderation ${m14Ids.review}`, { Decision: 'rejected' });
  await screen.findByText(/rejection needs a rejection reason/);
  expect(f.requests.some((r) => r.method === 'PATCH')).toBe(false);
});
it('lost campaign creation retains identical clientId and content', async () => {
  const f = new M14Fixture();
  f.loseNext = true;
  const { router } = setup('/admin/content/campaigns', f);
  await review('Campaign creation', {
    'Campaign subject': 'Synthetic campaign',
    'Campaign message': 'Plain campaign content.',
  });
  await confirm();
  await screen.findByRole('button', { name: 'Retry same campaign creation' });
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Refresh current records',
    }),
  );
  await screen.findByText(/Further operations are locked/);
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry same campaign creation' }),
  );
  await screen.findByRole('heading', { name: `Campaign ${m14Ids.campaign}` });
  expect(router.state.location.pathname).toContain(m14Ids.campaign);
  const writes = f.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(f.creations.size).toBe(1);
});
it('campaign dispatch freezes once and queued counts do not claim delivery', async () => {
  const f = new M14Fixture();
  f.campaigns.set(m14Ids.campaign, {
    id: m14Ids.campaign,
    status: 'draft',
    version: 1,
    deliveryStates: [],
  });
  setup(`/admin/content/campaigns/${m14Ids.campaign}`, f);
  await review('Campaign dispatch');
  expect(f.dispatches).toBe(0);
  await confirm();
  await saved();
  expect(f.dispatches).toBe(1);
  expect(screen.queryByRole('form', { name: 'Campaign dispatch' })).toBeNull();
  expect(screen.getByText(/pending: 2/)).toBeVisible();
  expect(screen.getByText(/do not prove recipient/)).toBeVisible();
});
it('oversized audience is an explicit failure without a successful dispatch', async () => {
  const f = new M14Fixture();
  f.audienceTooLarge = true;
  f.campaigns.set(m14Ids.campaign, {
    id: m14Ids.campaign,
    status: 'draft',
    version: 1,
    deliveryStates: [],
  });
  setup(`/admin/content/campaigns/${m14Ids.campaign}`, f);
  await review('Campaign dispatch');
  await confirm();
  await screen.findByText(/exceeds 500/);
  expect(f.dispatches).toBe(0);
});
it('hard suppression has explicit confirmation and no unsuppression control', async () => {
  const { f } = setup('/admin/content/suppressions');
  await review('Recipient suppression', {
    'User ID to suppress': m14Ids.owner,
  });
  expect(f.suppressed.size).toBe(0);
  await confirm();
  await screen.findByText(/Suppression acknowledged/);
  expect(f.suppressed.has(m14Ids.owner)).toBe(true);
  expect(screen.queryByRole('button', { name: /unsuppress/i })).toBeNull();
});
it('uncertain suppression cannot blindly repeat through refresh', async () => {
  const f = new M14Fixture();
  f.loseNext = true;
  setup('/admin/content/suppressions', f);
  await review('Recipient suppression', {
    'User ID to suppress': m14Ids.owner,
  });
  await confirm();
  await screen.findByText(/Further operations are locked/);
  expect(
    screen.getByRole('button', {
      name: 'Refresh current records',
    }),
  ).toBeDisabled();
  expect(f.suppressed.has(m14Ids.owner)).toBe(true);
});
it('email job metadata hides arbitrary error detail and never offers resend', async () => {
  const f = new M14Fixture();
  f.email.lastError = 'private recipient or token text';
  setup(`/admin/content/email-jobs?id=${m14Ids.email}`, f);
  await screen.findByText(/Recorded error; inspect/);
  expect(screen.queryByText('private recipient or token text')).toBeNull();
  expect(screen.queryByRole('button', { name: /resend/i })).toBeNull();
});
it('assignment and close are versioned, confirmed, cancelable and recoverable', async () => {
  const { f } = setup(supportPath);
  await review('Conversation change', {
    'Conversation status': 'closed',
    'Assigned staff ID (blank means unassigned)': m14Ids.actor,
  });
  await userEvent.click(
    screen.getByRole('button', { name: 'Cancel operation' }),
  );
  expect(f.threads[0]?.status).toBe('open');
  await review('Conversation change', {
    'Conversation status': 'closed',
    'Assigned staff ID (blank means unassigned)': m14Ids.actor,
  });
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Confirm conversation change',
    }),
  );
  await screen.findByText(/Current conversation loaded/);
  expect(f.threads[0]?.status).toBe('closed');
  expect(f.threads[0]?.assignedTo).toBe(m14Ids.actor);
  expect(screen.getByRole('button', { name: 'Send reply' })).toBeDisabled();
});
it('stale thread decision cannot blindly replay', async () => {
  const { f } = setup(supportPath);
  await review('Conversation change', { 'Conversation status': 'closed' });
  f.threads[0]!.version++;
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Confirm conversation change',
    }),
  );
  await screen.findByText(/Conversation changed/);
  expect(
    screen.getByRole('button', { name: 'Review conversation change' }),
  ).toBeDisabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh conversation' }),
  );
  await screen.findByText(/Current conversation loaded/);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});
it('lost staff reply reuses the clientId and renders hostile text safely', async () => {
  const f = new M14Fixture();
  f.messages[0]!.body = '<img src=x onerror=alert(1)>';
  setup(supportPath, f);
  await screen.findByText('<img src=x onerror=alert(1)>');
  expect(document.querySelector('img[src="x"]')).toBeNull();
  const b = screen.getByRole('button', { name: 'Send reply' });
  await waitFor(() => expect(b).toBeEnabled());
  await userEvent.type(
    screen.getByLabelText('Reply', { exact: true }),
    'Synthetic staff reply',
  );
  f.loseNext = true;
  await userEvent.click(b);
  await userEvent.click(
    await screen.findByRole('button', { name: 'Retry same reply' }),
  );
  await screen.findByText(/Reply saved/);
  const writes = f.requests.filter((r) => r.method === 'POST');
  expect(writes).toHaveLength(2);
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(f.messages).toHaveLength(2);
});
it('revoked staff access removes conversation and messages', async () => {
  const { f } = setup(supportPath);
  await screen.findByText('Synthetic customer question');
  f.allowed = false;
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh conversation' }),
  );
  await screen.findByText(/Support or administrator permission/);
  expect(screen.queryByText('Synthetic customer question')).toBeNull();
});
it.each([
  '/admin/content?after=',
  '/admin/content/reviews?status=bogus',
  '/admin/content/campaigns/bad',
  '/admin/support/bad',
])('invalid private links avoid HTTP %s', async (path) => {
  const { f } = setup(path);
  await screen.findByRole('alert');
  expect(f.requests).toHaveLength(0);
});
it('audit and staff pages disclose absent contracts without fake feeds', async () => {
  const { f, router } = setup('/admin/audit-log');
  await screen.findByRole('heading', { name: 'Available resource histories' });
  expect(screen.queryByRole('button', { name: /export/i })).toBeNull();
  expect(f.requests).toHaveLength(0);
  await router.navigate('/admin/staff');
  await screen.findByRole('heading', { name: 'Staff management unavailable' });
  expect(f.requests).toHaveLength(0);
});

it('public promotions use published server projection and internal verified targets', async () => {
  const f = new M14Fixture();
  const b = { ...f.banners[0]!, status: 'published' };
  server.use(
    http.get('*/api/v1/banners', () =>
      HttpResponse.json({ data: { items: [b], nextCursor: null } }),
    ),
  );
  setup('/');
  const link = await screen.findByRole('link', {
    name: 'Explore Synthetic homepage banner',
  });
  expect(link).toHaveAttribute('href', `/products/${m14Ids.product}`);
  expect(
    screen.queryByRole('button', { name: 'Confirm content operation' }),
  ).toBeNull();
});
it('public promotions reject an invalid private draft projection', async () => {
  const f = new M14Fixture();
  server.use(
    http.get('*/api/v1/banners', () =>
      HttpResponse.json({ data: { items: f.banners, nextCursor: null } }),
    ),
  );
  setup('/');
  await screen.findByText('Promotions could not be loaded.');
  expect(
    screen.queryByRole('link', { name: 'Explore Synthetic homepage banner' }),
  ).toBeNull();
});
