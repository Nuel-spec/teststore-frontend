import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from './session';
import { PageTitle } from '../../shared/ui/page-title';
import type { User } from './contracts';
import { authApi } from './api';

export function RequireRole({
  role,
}: {
  role: User['role'] | readonly User['role'][];
}) {
  const session = useSession();
  const me = authApi.useMeQuery(undefined, {
    skip: !session.user,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const location = useLocation();
  if (session.pending || me.isLoading)
    return (
      <main className="page" role="status">
        Checking your account…
      </main>
    );
  if (!session.user)
    return (
      <Navigate
        replace
        to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search + location.hash)}`}
      />
    );
  if (
    !(typeof role === 'string'
      ? session.user.role === role
      : role.includes(session.user.role))
  )
    return (
      <main className="page">
        <PageTitle title="Access denied" />
        <h1>Access denied</h1>
        <p>This account does not have access to this workspace.</p>
        <Link to="/">Return to storefront</Link>
      </main>
    );
  return <Outlet />;
}
