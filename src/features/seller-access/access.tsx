import { Link, Outlet } from 'react-router-dom';
import { AccountControl } from '../auth';
import { Button } from '../../shared/ui/button';
import { PageTitle } from '../../shared/ui/page-title';
import { sellerAccessApi } from './api';

const statusCopy = {
  pending: [
    'Seller approval pending',
    'Your seller application is awaiting approval.',
  ],
  suspended: [
    'Seller access suspended',
    'Your seller account is suspended. Contact support for assistance.',
  ],
  rejected: [
    'Seller application rejected',
    'Your seller application has not been approved. Contact support for assistance.',
  ],
  approved: [
    'Could not check seller access',
    'The seller eligibility response was inconsistent. Please try again.',
  ],
} as const;

export function RequireSellerApproval() {
  const query = sellerAccessApi.useSellerCapabilitiesQuery(undefined, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const approved =
    !query.isError && query.data?.canSell && query.data.status === 'approved';
  if (approved)
    return (
      <>
        {query.isFetching && (
          <main className="page" role="status">
            Checking seller access…
          </main>
        )}
        <div hidden={query.isFetching}>
          <Outlet />
        </div>
      </>
    );
  if (query.isFetching || query.isUninitialized)
    return (
      <main className="page" role="status">
        Checking seller access…
      </main>
    );
  const status =
    query.error && 'status' in query.error ? query.error.status : undefined;
  const [title, description] = query.isError
    ? status === 404
      ? [
          'Seller account required',
          'This account does not have a seller application. An approved seller application is required to open this workspace.',
        ]
      : status === 401
        ? [
            'Session expired',
            'Sign out and sign in again to check your seller access.',
          ]
        : [
            'Could not check seller access',
            'We could not confirm your seller access. Please try again.',
          ]
    : query.data
      ? statusCopy[query.data.status]
      : ['Could not check seller access', 'Please try again.'];
  return (
    <main className="page">
      <PageTitle title={title} />
      <h1>{title}</h1>
      <p>{description}</p>
      {((query.isError && status !== 404 && status !== 401) ||
        (!query.isError && query.data?.status === 'approved')) && (
        <Button onClick={() => void query.refetch()}>Try again</Button>
      )}
      <p>
        <Link to="/">Return to storefront</Link>
      </p>
      <p>
        <Link to="/support">Help &amp; support</Link>
      </p>
      <p>
        <Link
          to={
            status === 404 ? '/seller/apply' : '/seller/settings/verification'
          }
        >
          {status === 404 ? 'Apply to sell' : 'View application & verification'}
        </Link>
      </p>
      <AccountControl />
    </main>
  );
}
