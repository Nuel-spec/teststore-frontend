import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { http, HttpResponse, delay } from 'msw';
import { createAppStore } from '../../app/store';
import { routes } from '../../app/router';
import { server } from '../../test/server';
import { mockTokens } from '../../test/auth-fixtures';
import { authApi } from './api';
import { safeReturnTo } from './return-to';

function setup(path = '/login') {
  const store = createAppStore();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { store, router };
}
async function fillLogin(email = 'customer@example.test') {
  await userEvent.type(await screen.findByLabelText('Email address'), email);
  await userEvent.type(
    screen.getByLabelText('Password'),
    'Synthetic password 123!',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

it('redirects a guest deep link and denies a customer access to admin', async () => {
  const { router } = setup('/admin/orders');
  await screen.findByRole('heading', { name: 'Sign in to your account' });
  expect(router.state.location.search).toContain('returnTo=%2Fadmin%2Forders');
  await fillLogin();
  expect(
    await screen.findByRole('heading', { name: 'Access denied' }),
  ).toBeInTheDocument();
});
it('signs in a seller and returns to the requested section', async () => {
  setup('/seller/products');
  await fillLogin('seller@example.test');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Products' }),
  ).toBeInTheDocument();
});
it('validates password length and toggles password visibility', async () => {
  setup();
  await userEvent.type(
    screen.getByLabelText('Email address'),
    'person@example.test',
  );
  await userEvent.type(screen.getByLabelText('Password'), 'short');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(
    await screen.findByText('Use at least 12 characters.'),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
});
it.each([
  [401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.'],
  [403, 'EMAIL_UNVERIFIED', 'Verify your email before signing in.'],
  [429, 'RATE_LIMITED', 'Too many attempts.'],
])('presents authentication rejection %s', async (status, code, message) => {
  server.use(
    http.post('*/api/v1/auth/login', () =>
      HttpResponse.json({ error: { code } }, { status: Number(status) }),
    ),
  );
  setup();
  await fillLogin();
  expect(await screen.findByRole('alert')).toHaveTextContent(String(message));
});
it('does not persist credentials and clears the session after logout', async () => {
  const { store } = setup();
  await fillLogin();
  await screen.findByRole('button', { name: 'Sign out' });
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(JSON.stringify(store.getState())).not.toContain('c'.repeat(43));
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(store.credentials.accessToken).toBeUndefined());
  expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
});
it('serializes concurrent refresh and retries expired protected requests', async () => {
  const store = createAppStore();
  store.credentials.install(mockTokens('seller'));
  let refreshes = 0;
  server.use(
    http.post('*/api/v1/auth/logout', ({ request }) =>
      request.headers.get('authorization') === `Bearer ${'s'.repeat(43)}`
        ? HttpResponse.json({}, { status: 401 })
        : new HttpResponse(null, { status: 204 }),
    ),
    http.get('*/api/v1/me', ({ request }) =>
      request.headers.get('authorization') === `Bearer ${'s'.repeat(43)}`
        ? HttpResponse.json(
            { error: { code: 'UNAUTHENTICATED' } },
            { status: 401 },
          )
        : HttpResponse.json({
            data: {
              id: 'one',
              email: 'person@example.test',
              name: 'Customer',
              role: 'customer',
              verified: true,
            },
          }),
    ),
    http.post('*/api/v1/auth/refresh', async () => {
      refreshes++;
      await delay(30);
      return HttpResponse.json(mockTokens());
    }),
  );
  const first = store.dispatch(authApi.endpoints.me.initiate());
  const second = store.dispatch(authApi.endpoints.logout.initiate());
  await Promise.all([first.unwrap(), second.unwrap()]);
  expect(refreshes).toBe(1);
  first.unsubscribe();
});
it('clears credentials after an uncertain refresh without retrying the token', async () => {
  const store = createAppStore();
  store.credentials.install(mockTokens());
  let refreshes = 0;
  server.use(
    http.get('*/api/v1/me', () => HttpResponse.json({}, { status: 401 })),
    http.post('*/api/v1/auth/refresh', () => {
      refreshes++;
      return HttpResponse.error();
    }),
  );
  await expect(
    store.dispatch(authApi.endpoints.me.initiate()).unwrap(),
  ).rejects.toBeDefined();
  expect(store.credentials.accessToken).toBeUndefined();
  expect(refreshes).toBe(1);
  store.credentials.clear();
  store.dispatch(authApi.util.resetApiState());
});
it('does not resurrect or clear a newer login after an old refresh finishes', async () => {
  const store = createAppStore();
  store.credentials.install(mockTokens('seller'));
  let announce: (() => void) | undefined;
  let release: (() => void) | undefined;
  const started = new Promise<void>((resolve) => {
    announce = resolve;
  });
  const finish = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get('*/api/v1/me', () => HttpResponse.json({}, { status: 401 })),
    http.post('*/api/v1/auth/refresh', async () => {
      announce?.();
      await finish;
      return HttpResponse.json(mockTokens('seller'));
    }),
  );
  const request = store.dispatch(authApi.endpoints.me.initiate());
  await started;
  store.credentials.clear();
  store.credentials.install(mockTokens('administrator'));
  release?.();
  await expect(request.unwrap()).rejects.toBeDefined();
  expect(store.credentials.accessToken).toBe('a'.repeat(43));
  request.unsubscribe();
  store.dispatch(authApi.util.resetApiState());
});

it('rejects malformed token responses without opening a session', async () => {
  server.use(
    http.post('*/api/v1/auth/login', () =>
      HttpResponse.json({ data: { accessToken: 'invalid' } }),
    ),
  );
  const { store } = setup();
  await fillLogin();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'could not complete',
  );
  expect(store.credentials.accessToken).toBeUndefined();
});
it.each([
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  '/login?returnTo=/admin',
  '/\t/evil.example',
  '/foo/../login',
  '/LOGIN/',
])('rejects unsafe or looping return path %s', (value) =>
  expect(safeReturnTo(value)).toBe('/'),
);

it('shows an expired reset-token error without creating a session', async () => {
  server.use(
    http.post('*/api/v1/auth/password/reset', () =>
      HttpResponse.json({ error: { code: 'INVALID_TOKEN' } }, { status: 400 }),
    ),
  );
  const { store } = setup('/reset-password');
  await userEvent.type(screen.getByLabelText('Email token'), 'r'.repeat(43));
  await userEvent.type(
    screen.getByLabelText('New password'),
    'Synthetic password 123!',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Reset password' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'invalid, expired, or already used',
  );
  expect(store.credentials.accessToken).toBeUndefined();
});

it('does not retain partial authentication tokens in a malformed-response error', async () => {
  const token = 't'.repeat(43);
  server.use(
    http.post(
      '*/api/v1/auth/login',
      () =>
        new HttpResponse(`{"data":{"accessToken":"${token}"`, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
  const store = createAppStore();
  await expect(
    store
      .dispatch(
        authApi.endpoints.login.initiate({
          email: 'customer@example.test',
          password: 'Synthetic password 123!',
        }),
      )
      .unwrap(),
  ).rejects.toBeDefined();
  expect(JSON.stringify(store.getState())).not.toContain(token);
  expect(store.credentials.accessToken).toBeUndefined();
});
