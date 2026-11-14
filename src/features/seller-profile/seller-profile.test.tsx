import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { routes } from '../../app/router';
import { createAppStore } from '../../app/store';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import {
  SellerProfileFixture,
  sellerProfile,
} from '../../test/seller-profile-fixtures';
import { sellerProfileHandlers } from '../../test/seller-profile-handlers';

function setup(
  fixture = new SellerProfileFixture(),
  path = '/seller/apply',
  authenticated = true,
) {
  server.use(...sellerProfileHandlers(fixture));
  const store = createAppStore();
  if (authenticated) store.credentials.install(mockTokens());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router, fixture };
}
async function fill() {
  await userEvent.type(
    await screen.findByLabelText('Store display name'),
    'Synthetic Shop',
  );
  await userEvent.type(screen.getByLabelText('Phone number'), '+2348000000000');
}
it('submits a verified individual application without identity, business or ownership fields', async () => {
  const { fixture } = setup();
  await fill();
  await userEvent.click(
    screen.getByRole('button', { name: 'Submit seller application' }),
  );
  await screen.findByRole('heading', { name: 'Application pending' });
  const request = fixture.requests.find((item) => item.method === 'POST');
  expect(request?.body).toEqual({
    sellerType: 'individual',
    displayName: 'Synthetic Shop',
    phone: '+2348000000000',
  });
  expect(request?.headers.has('authorization')).toBe(true);
  expect(request?.headers.has('x-guest-token')).toBe(false);
  expect(
    fixture.requests.filter((item) => item.method === 'POST'),
  ).toHaveLength(1);
});
it('requires a business name only for business applications', async () => {
  const { fixture } = setup();
  await fill();
  await userEvent.selectOptions(
    screen.getByLabelText('Seller type'),
    'business',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Submit seller application' }),
  );
  await screen.findByText('Enter the business name.');
  expect(fixture.requests.some((item) => item.method === 'POST')).toBe(false);
  await userEvent.type(
    screen.getByLabelText('Business name'),
    'Synthetic Business',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Submit seller application' }),
  );
  await screen.findByRole('heading', { name: 'Application pending' });
  expect(fixture.profile?.businessName).toBe('Synthetic Business');
});
it('unregisters the business name when switching back to individual', async () => {
  const { fixture } = setup();
  await fill();
  await userEvent.selectOptions(
    screen.getByLabelText('Seller type'),
    'business',
  );
  await userEvent.type(
    screen.getByLabelText('Business name'),
    'Temporary business',
  );
  await userEvent.selectOptions(
    screen.getByLabelText('Seller type'),
    'individual',
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Submit seller application' }),
  );
  await screen.findByRole('heading', { name: 'Application pending' });
  expect(
    fixture.requests.find((item) => item.method === 'POST')?.body,
  ).not.toHaveProperty('businessName');
});
it.each(['pending', 'approved', 'rejected', 'suspended'] as const)(
  'shows existing %s application without allowing duplicate submission',
  async (status) => {
    const fixture = new SellerProfileFixture();
    fixture.profile = { ...sellerProfile, status };
    setup(fixture);
    await screen.findByRole('region', { name: 'Application status' });
    expect(
      screen.queryByRole('button', { name: 'Submit seller application' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Open seller workspace' }) !== null,
    ).toBe(status === 'approved');
    expect(
      screen.getByText('Identity: not started · not verified'),
    ).toBeInTheDocument();
  },
);
it('recovers a committed application after a lost response without posting again', async () => {
  const { fixture } = setup();
  let blockReads = false;
  server.use(
    http.post('*/api/v1/sellers', async ({ request }) => {
      fixture.handle(
        'POST',
        '/api/v1/sellers',
        request.headers,
        await request.json(),
      );
      blockReads = true;
      return HttpResponse.error();
    }),
    http.get('*/api/v1/sellers/me', ({ request }) => {
      const result = fixture.handle(
        'GET',
        '/api/v1/sellers/me',
        request.headers,
        undefined,
      );
      return blockReads
        ? HttpResponse.json(
            { error: { code: 'INTERNAL_ERROR' } },
            { status: 500 },
          )
        : HttpResponse.json(result.json, { status: result.status });
    }),
  );
  await fill();
  await userEvent.click(
    screen.getByRole('button', { name: 'Submit seller application' }),
  );
  await screen.findByRole('button', { name: 'Retry application' });
  blockReads = false;
  await userEvent.click(
    screen.getByRole('button', { name: 'Retry application' }),
  );
  await screen.findByRole('heading', { name: 'Application pending' });
  expect(
    fixture.requests.filter((item) => item.method === 'POST'),
  ).toHaveLength(1);
});
it('keeps pending settings readable while seller operations remain approval-gated', async () => {
  const fixture = new SellerProfileFixture();
  fixture.profile = { ...sellerProfile, status: 'pending' };
  setup(fixture, '/seller/settings/profile');
  await screen.findByText('Synthetic Store');
  expect(
    screen.getByText(/Profile editing is not available/),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Products' }));
  await screen.findByRole('heading', { name: 'Seller approval pending' });
  expect(
    screen.queryByRole('navigation', { name: 'Seller navigation' }),
  ).not.toBeInTheDocument();
});
it('explains deferred identity verification without a file input or identity POST', async () => {
  const fixture = new SellerProfileFixture();
  fixture.profile = { ...sellerProfile };
  setup(fixture, '/seller/settings/verification');
  await screen.findByRole('heading', {
    name: 'Identity verification is not available',
  });
  expect(document.querySelector('input[type="file"]')).toBeNull();
  expect(fixture.requests.some((item) => item.method !== 'GET')).toBe(false);
});
it('links security to the documented password-reset flow without inventing change-password calls', async () => {
  const { fixture } = setup(
    new SellerProfileFixture(),
    '/seller/settings/security',
  );
  const reset = await screen.findByRole('link', { name: 'Reset password' });
  expect(reset).toHaveAttribute('href', '/forgot-password');
  await userEvent.click(reset);
  await screen.findByRole('heading', { name: 'Forgot your password?' });
  expect(fixture.requests.some((item) => item.method !== 'GET')).toBe(false);
});
it('redirects guests to sign-in with the seller application return path', async () => {
  const { router, fixture } = setup(
    new SellerProfileFixture(),
    '/seller/apply',
    false,
  );
  await screen.findByRole('heading', { name: 'Sign in to your account' });
  expect(router.state.location.search).toContain('returnTo=%2Fseller%2Fapply');
  expect(fixture.requests).toHaveLength(0);
});
it('refuses to display another owner’s profile or malformed identity details', async () => {
  setup(new SellerProfileFixture(), '/seller/settings/profile');
  server.use(
    http.get('*/api/v1/sellers/me', () =>
      HttpResponse.json({
        data: {
          ...sellerProfile,
          userId: '99999999-9999-4999-8999-999999999999',
          displayName: 'Another owner',
        },
      }),
    ),
  );
  await screen.findByRole('button', { name: 'Retry profile' });
  expect(screen.queryByText('Another owner')).not.toBeInTheDocument();
});
it('refreshes approval state without claiming that identity became verified', async () => {
  const fixture = new SellerProfileFixture();
  fixture.profile = { ...sellerProfile, status: 'pending' };
  setup(fixture);
  await screen.findByRole('heading', { name: 'Application pending' });
  fixture.profile.status = 'approved';
  await userEvent.click(
    screen.getByRole('button', { name: 'Refresh application status' }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole('link', { name: 'Open seller workspace' }),
    ).toBeInTheDocument(),
  );
  expect(
    screen.getByText('Identity: not started · not verified'),
  ).toBeInTheDocument();
});
