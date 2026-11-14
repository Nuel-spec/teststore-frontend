import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from '../shared/api/base-api';
import { AuthCredentials } from '../features/auth/credentials';

export const createAppStore = () => {
  const credentials = new AuthCredentials();
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: { extraArgument: credentials } }).concat(
        baseApi.middleware,
      ),
    // Auth form arguments may contain passwords; do not expose them in DevTools.
    devTools: false,
  });
  return Object.assign(store, { credentials });
};

export type AppStore = ReturnType<typeof createAppStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
