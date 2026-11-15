import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { operationsApi } from './api';
import { label, returnStatuses } from './contracts';
import { OperationNavigation, ReadError, RequestSummary } from './ui';
import { useOperationsScope } from './owner';
import './admin-operations.css';
export function AdminReturnsPage() {
  const scope = useOperationsScope();
  return scope ? <Queue key={scope} scope={scope} /> : null;
}
function Queue({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams(),
    after = params.get('after') ?? undefined,
    status = params.get('status') ?? 'all';
  const valid =
    (after === undefined || z.uuid().safeParse(after).success) &&
    (status === 'all' || z.enum(returnStatuses).safeParse(status).success);
  const query = operationsApi.useAdminReturnsQuery(
    { scope, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const data = query.currentData;
  function pageLink(cursor?: string) {
    const q = new URLSearchParams(params);
    if (cursor) q.set('after', cursor);
    else q.delete('after');
    return `/admin/returns${q.size ? `?${q.toString()}` : ''}`;
  }
  return (
    <div className="page admin-operations">
      <PageHeader
        title="Returns"
        description="Review recorded returns and cancellations; inspect physically received goods."
        breadcrumbs={[
          { label: 'Admin dashboard', to: '/admin' },
          { label: 'Returns' },
        ]}
      />
      <OperationNavigation />
      {!valid ? (
        <section className="operation-card" role="alert">
          <p>This returns link has an invalid cursor or status.</p>
          <Link to="/admin/returns">First returns page</Link>
        </section>
      ) : (
        <>
          {query.isFetching && <p role="status">Loading return requests…</p>}
          {query.isError ? (
            <ReadError
              error={query.error}
              busy={query.isFetching}
              retry={() => void query.refetch()}
            />
          ) : (
            data && (
              <>
                <section className="operation-card">
                  <h2>Return requests</h2>
                  <p>
                    Up to 50 requests ordered by request ID. Counts and filters
                    cover this returned page only; there is no global status
                    filter or total.
                  </p>
                  <p>
                    {data.items.length} requests on this page;{' '}
                    {data.items.filter((r) => r.status === 'requested').length}{' '}
                    awaiting review.
                  </p>
                  <div className="operation-toolbar operation-filter">
                    <label>
                      Status on this page
                      <select
                        value={status}
                        onChange={(event) => {
                          const q = new URLSearchParams(params);
                          if (event.target.value === 'all') q.delete('status');
                          else q.set('status', event.target.value);
                          setParams(q);
                        }}
                      >
                        <option value="all">All statuses</option>
                        {returnStatuses.map((s) => (
                          <option key={s} value={s}>
                            {label(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      variant="secondary"
                      disabled={query.isFetching}
                      onClick={() => void query.refetch()}
                    >
                      Refresh returns
                    </Button>
                  </div>
                  <ul className="operation-list">
                    {data.items
                      .filter((r) => status === 'all' || r.status === status)
                      .map((r) => {
                        const q = new URLSearchParams(params);
                        q.set('orderId', r.orderId);
                        return (
                          <li key={r.id}>
                            <RequestSummary request={r} />
                            <p>Order {r.orderId}</p>
                            <Link to={`/admin/returns/${r.id}?${q.toString()}`}>
                              Review request {r.id}
                            </Link>
                          </li>
                        );
                      })}
                  </ul>
                  {!data.items.some(
                    (r) => status === 'all' || r.status === status,
                  ) && (
                    <p>
                      {data.items.length
                        ? 'No matching requests on this page. Choose another status or page.'
                        : 'No return requests on this page.'}
                    </p>
                  )}
                </section>
                <nav
                  aria-label="Return request pages"
                  className="operation-toolbar"
                >
                  {after && <Link to={pageLink()}>First returns page</Link>}
                  {data.nextCursor && (
                    <Link to={pageLink(data.nextCursor)}>
                      Next returns page
                    </Link>
                  )}
                </nav>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
