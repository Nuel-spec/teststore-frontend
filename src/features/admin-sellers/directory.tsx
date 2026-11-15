import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { adminSellersApi } from './api';
import { statuses, statusSchema, statusLabels } from './contracts';
import { useAdminScope } from './owner';
import { LoadError, SellerNavigation, StatusBadge } from './ui';
import './admin-sellers.css';

export function AdminOverviewPage() {
  const scope = useAdminScope();
  return scope ? <Directory key={scope} scope={scope} overview /> : null;
}
export function AdminSellersPage({
  reviewQueue = false,
}: {
  reviewQueue?: boolean;
}) {
  const scope = useAdminScope();
  return scope ? (
    <Directory
      key={`${scope}-${reviewQueue}`}
      scope={scope}
      reviewQueue={reviewQueue}
    />
  ) : null;
}
function Directory({
  scope,
  overview = false,
  reviewQueue = false,
}: {
  scope: string;
  overview?: boolean;
  reviewQueue?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const after = overview ? undefined : (params.get('after') ?? undefined);
  const defaultStatus = reviewQueue ? 'pending' : 'all';
  const filter = overview ? 'all' : (params.get('status') ?? defaultStatus);
  const valid =
    (after === undefined || z.uuid().safeParse(after).success) &&
    (filter === 'all' || statusSchema.safeParse(filter).success);
  const query = adminSellersApi.useAdminSellersQuery(
    { scope, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const data = query.currentData;
  const path = reviewQueue ? '/admin/verification' : '/admin/sellers';
  const title = overview
    ? 'Admin dashboard'
    : reviewQueue
      ? 'Application review'
      : 'Seller management';
  const suffix = params.size ? `?${params.toString()}` : '';
  function pageLink(cursor?: string) {
    const next = new URLSearchParams();
    if (cursor) next.set('after', cursor);
    if (filter !== defaultStatus) next.set('status', filter);
    return `${path}${next.size ? `?${next.toString()}` : ''}`;
  }
  return (
    <div className="page admin-sellers">
      <PageHeader
        title={title}
        description="Review seller applications and marketplace access. Identity verification remains unavailable."
        breadcrumbs={[
          { label: 'Admin dashboard', ...(overview ? {} : { to: '/admin' }) },
          ...(!overview
            ? [{ label: reviewQueue ? 'Application review' : 'Sellers' }]
            : []),
        ]}
      />
      <SellerNavigation />
      {!valid ? (
        <section className="admin-sellers-card" role="alert">
          <p>This application list link has an invalid cursor or status.</p>
          <Link to={path}>Back to first application page</Link>
        </section>
      ) : (
        <>
          {query.isFetching && (
            <p role="status">Loading seller applications…</p>
          )}
          {query.isError ? (
            <LoadError
              error={query.error}
              retry={() => void query.refetch()}
              busy={query.isFetching}
            />
          ) : (
            data && (
              <>
                <h2>
                  {overview
                    ? 'Seller application snapshot'
                    : 'Applications on this page'}
                </h2>
                <p>
                  Counts and filters cover{' '}
                  {overview ? 'the first returned page' : 'this returned page'}{' '}
                  only, up to 50 applications. They are not marketplace-wide
                  totals. Records are ordered by application ID, not submission
                  date.
                </p>
                <section aria-label="Application page counts">
                  <dl className="admin-seller-counts">
                    {statuses.map((status) => (
                      <div key={status}>
                        <dt>{statusLabels[status]}</dt>
                        <dd>
                          {
                            data.items.filter(
                              (seller) => seller.status === status,
                            ).length
                          }
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <div className="admin-sellers-toolbar">
                  <Button
                    variant="secondary"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                  >
                    Refresh applications
                  </Button>
                  {!overview && (
                    <>
                      <label htmlFor="admin-seller-status">
                        Status on this page
                      </label>
                      <select
                        id="admin-seller-status"
                        value={filter}
                        onChange={(event) => {
                          const next = new URLSearchParams(params);
                          if (event.target.value === defaultStatus)
                            next.delete('status');
                          else next.set('status', event.target.value);
                          setParams(next);
                        }}
                      >
                        <option value="all">All statuses</option>
                        {statuses.map((status) => (
                          <option key={status} value={status}>
                            {statusLabels[status]}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
                {overview ? (
                  <section className="admin-sellers-card">
                    <h2>Manual seller review</h2>
                    <p>
                      Open application review to inspect current profiles and
                      recorded decisions before approving, rejecting or
                      suspending marketplace access.
                    </p>
                    <Link
                      className="button button--primary"
                      to="/admin/verification"
                    >
                      Review applications
                    </Link>
                    <p>
                      Use seller management to review marketplace access.
                      Marketplace-wide sales and operational summaries are not
                      available in this view.
                    </p>
                  </section>
                ) : (
                  <>
                    {reviewQueue && (
                      <p>
                        This queue supports manual application decisions.
                        Identity checks and identity documents are not
                        available.
                      </p>
                    )}
                    <section className="admin-sellers-card">
                      <h2>
                        {reviewQueue
                          ? 'Manual review queue'
                          : 'Seller applications'}
                      </h2>
                      <ul className="admin-sellers-list">
                        {data.items
                          .filter(
                            (seller) =>
                              filter === 'all' || seller.status === filter,
                          )
                          .map((seller) => (
                            <li key={seller.id}>
                              <div>
                                <h3>
                                  <Link
                                    aria-describedby={`application-${seller.id}`}
                                    to={`${path}/${seller.id}${suffix}`}
                                  >
                                    {seller.displayName}
                                  </Link>
                                </h3>
                                <p>
                                  {seller.sellerType === 'business'
                                    ? 'Business application — self-declared business name'
                                    : 'Individual application'}
                                </p>
                                <small id={`application-${seller.id}`}>
                                  Application {seller.id} · Identity not
                                  verified
                                </small>
                              </div>
                              <StatusBadge status={seller.status} />
                            </li>
                          ))}
                      </ul>
                      {!data.items.some(
                        (seller) =>
                          filter === 'all' || seller.status === filter,
                      ) && (
                        <p>
                          {filter === 'all'
                            ? 'No seller applications on this page.'
                            : 'No matching applications on this page. Check another page or choose All statuses.'}
                        </p>
                      )}
                    </section>
                    <nav
                      className="admin-sellers-toolbar"
                      aria-label="Application pages"
                    >
                      {after !== undefined && (
                        <Link to={pageLink()}>First application page</Link>
                      )}
                      {data.nextCursor && (
                        <Link to={pageLink(data.nextCursor)}>
                          Next application page
                        </Link>
                      )}
                    </nav>
                  </>
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
