import { sanitizeDebugAction, sanitizeDebugState } from './devtools';
import { configureStore } from '@reduxjs/toolkit';

vi.mock('@reduxjs/toolkit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@reduxjs/toolkit')>();
  return { ...actual, configureStore: vi.fn(actual.configureStore) };
});

it.each([true, false])(
  'connects the extension only in development: DEV=%s',
  async (development) => {
    vi.mocked(configureStore).mockClear();
    vi.stubEnv('DEV', development);
    vi.resetModules();
    try {
      const { createAppStore } = await import('./store');
      const store = createAppStore();
      expect(store.getState().api).toBeDefined();
      if (development) {
        expect(configureStore).toHaveBeenCalledWith(
          expect.objectContaining({
            devTools: expect.objectContaining({
              name: 'TestStore (local debug)',
              trace: false,
              actionSanitizer: expect.any(Function),
              stateSanitizer: expect.any(Function),
              features: { pause: true },
            }),
          }),
        );
      } else
        expect(configureStore).toHaveBeenCalledWith(
          expect.objectContaining({ devTools: false }),
        );
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  },
);

it('shows action lifecycle and endpoint without copying credentials, bodies or errors', () => {
  const action = {
    type: 'api/executeMutation/rejected',
    password: 'synthetic-top-level-secret',
    payload: { data: 'synthetic-raw-response' },
    error: { message: 'synthetic-private-error' },
    meta: {
      arg: {
        endpointName: 'login',
        originalArgs: { password: 'synthetic-password' },
      },
      baseQueryMeta: {
        request: new Request('https://example.test/?token=synthetic-token'),
      },
    },
  };
  expect(sanitizeDebugAction(action)).toEqual({
    type: 'api/executeMutation/rejected',
    endpointName: 'login',
  });
  expect(action.password).toBe('synthetic-top-level-secret');
  expect(action.meta.arg.originalArgs.password).toBe('synthetic-password');
});

it('projects query metadata without cache keys, private data, mutation arguments or future slices', () => {
  const state = {
    api: {
      queries: {
        'private-token-in-key': {
          endpointName: 'me',
          status: 'fulfilled',
          originalArgs: { token: 'synthetic-token' },
          data: {
            email: 'private@example.test',
            bankAccount: 'synthetic-account',
          },
        },
      },
      mutations: {
        'private-id': {
          endpointName: 'login',
          status: 'rejected',
          error: 'private response',
        },
      },
      subscriptions: { 'another-private-key': {} },
    },
    futureSlice: { secret: 'must never pass through' },
  };
  expect(sanitizeDebugState(state)).toEqual({
    api: {
      queries: [{ endpointName: 'me', status: 'fulfilled' }],
      mutations: [{ endpointName: 'login', status: 'rejected' }],
    },
  });
  expect(state.api.queries['private-token-in-key'].data.email).toBe(
    'private@example.test',
  );
  expect(state.futureSlice.secret).toBe('must never pass through');
});

it('handles unknown shapes and excludes malformed metadata', () => {
  expect(
    sanitizeDebugState({
      api: { queries: { bad: null, text: 'private' }, mutations: null },
    }),
  ).toEqual({ api: { queries: [], mutations: [] } });
  expect(
    sanitizeDebugState({
      api: {
        queries: {
          q: {
            endpointName: 'https://private.example/?token=secret',
            status: 'private error body',
          },
        },
      },
    }),
  ).toEqual({
    api: {
      queries: [{ endpointName: undefined, status: undefined }],
      mutations: [],
    },
  });
});
