import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from '../shared/api/base-api';
import { AuthCredentials } from '../features/auth/credentials';
import { BasketCredentials } from '../features/basket/credentials';
import { CheckoutCredentials } from '../features/checkout/credentials';

export const createAppStore = () => {
  const credentials = Object.assign(new AuthCredentials(), {
    basket: new BasketCredentials(),
    checkout: new CheckoutCredentials(),
  });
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
