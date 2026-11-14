import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { authApi, SessionContext } from '../features/auth';
import { useAppStore } from './hooks';

export function SessionBoundary() {
  const store = useAppStore();
  const [active, setActive] = useState(() =>
    Boolean(store.credentials.accessToken),
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [loginRequest] = authApi.useLoginMutation();
  const [logoutRequest] = authApi.useLogoutMutation();
  const [getMe] = authApi.useLazyMeQuery();
  const me = authApi.useMeQuery(undefined, {
    skip: !active,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const user = active && !me.isError ? me.data : undefined;
  return (
    <SessionContext.Provider
      value={{
        user,
        notice,
        pending: busy || (active && me.isLoading),
        async login(input) {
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
            store.dispatch(authApi.util.resetApiState());
            setBusy(false);
          }
        },
      }}
    >
      <Outlet />
    </SessionContext.Provider>
  );
}
