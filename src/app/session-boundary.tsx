import { Suspense, useState, useSyncExternalStore } from 'react';
import { Outlet } from 'react-router-dom';
import { authApi, SessionContext } from '../features/auth';
import { useAppStore } from './hooks';
import { NavigationFocus } from './navigation-focus';

export function SessionBoundary() {
  const store = useAppStore();
  useSyncExternalStore(store.credentials.subscribe, store.credentials.snapshot);
  const [active, setActive] = useState(() =>
    Boolean(store.credentials.accessToken),
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [loginRequest] = authApi.useLoginMutation();
  const [logoutRequest] = authApi.useLogoutMutation();
  const [getMe] = authApi.useLazyMeQuery();
  const hasSession = active && Boolean(store.credentials.accessToken);
  const me = authApi.useMeQuery(undefined, {
    skip: !hasSession,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const user = hasSession && !me.isError ? me.data : undefined;
  return (
    <SessionContext.Provider
      value={{
        user,
        notice:
          notice ||
          (hasSession && me.isError
            ? 'We could not verify your account. Check your connection and try again.'
            : '') ||
          (active && !hasSession
            ? 'Your session has ended. Please sign in again.'
            : ''),
        pending: busy || (hasSession && me.isLoading),
        accountUnavailable: hasSession && me.isError,
        retryAccount: () => {
          void me.refetch();
        },
        async login(input) {
          store.credentials.basket.clearCustomers();
          store.credentials.checkout.clearCustomers();
          setNotice('');
          setBusy(true);
          setActive(false);
          try {
            store.dispatch(authApi.util.resetApiState());
            await loginRequest(input).unwrap();
            await getMe().unwrap();
            setActive(true);
          } catch (error) {
            store.credentials.clear();
            store.dispatch(authApi.util.resetApiState());
            throw error;
          } finally {
            setBusy(false);
          }
        },
        async logout() {
          setBusy(true);
          try {
            await logoutRequest().unwrap();
          } catch (error) {
            setNotice(
              'Signed out on this device. Server sign-out could not be confirmed.',
            );
            throw error;
          } finally {
            store.credentials.clear();
            setActive(false);
            store.credentials.basket.clearCustomers();
            store.credentials.checkout.clearCustomers();
            store.dispatch(authApi.util.resetApiState());
            setBusy(false);
          }
        },
      }}
    >
      <Suspense
        fallback={
          <main id="main-content" className="page" tabIndex={-1}>
            <p role="status">Loading page…</p>
          </main>
        }
      >
        <NavigationFocus />
        <Outlet />
      </Suspense>
    </SessionContext.Provider>
  );
}
