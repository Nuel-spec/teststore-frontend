import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSession } from '../auth';
import { formatMoney, label, providerLabels } from '../seller-finance';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { reportsApi, reportError } from './api';
import { columns, kinds, querySchema, columnLabel } from './contracts';
import type { Query } from './contracts';
import '../admin-finance/finance.css';
const formSchema = z.object({
  kind: z.enum(kinds),
  provider: z.enum(['fake', 'paystack_test', 'paystack_live']),
  from: z.string().min(1),
  to: z.string().min(1),
});
function utc(value: string) {
  return value + (value.length === 16 ? ':00Z' : 'Z');
}
export function ReportsPage() {
  const { user } = useSession();
  return user?.verified &&
    (user.role === 'administrator' || user.role === 'finance') ? (
    <Reports key={user.id} scope={user.id} />
  ) : null;
}
function Reports({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams(),
    [download, exportState] = reportsApi.useCsvMutation(),
    [error, setError] = useState('');
  const attempted = ['kind', 'provider', 'from', 'to', 'after'].some((k) =>
    params.has(k),
  );
  const result = querySchema.safeParse(Object.fromEntries(params));
  const valid = attempted && result.success;
  const q = reportsApi.useReportQuery(
    {
      ...(result.success
        ? result.data
        : { kind: 'sales', provider: 'fake', from: '', to: '' }),
      scope,
    },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const day = new Date().toISOString().slice(0, 10);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      kind: result.success ? result.data.kind : 'sales',
      provider: result.success ? result.data.provider : 'fake',
      from: result.success ? result.data.from.slice(0, -1) : `${day}T00:00:00`,
      to: result.success ? result.data.to.slice(0, -1) : `${day}T23:59:59`,
    },
  });
  async function csv(input: Query) {
    setError('');
    try {
      const text = await download({
        ...input,
        scope,
        after: undefined,
      }).unwrap();
      const url = URL.createObjectURL(
        new Blob([text], { type: 'text/csv;charset=utf-8' }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `${input.kind}-${input.provider}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (e) {
      setError(reportError(e));
    } finally {
      exportState.reset();
    }
  }
  function page(after?: string) {
    const p = new URLSearchParams(params);
    if (after) p.set('after', after);
    else p.delete('after');
    return `?${p}`;
  }
  const d = q.currentData;
  return (
    <div className="page staff-finance">
      <PageHeader
        title="Reports"
        description="Persisted source totals and current positions with explicit provider scope."
        breadcrumbs={[{ label: 'Reports' }]}
      />
      <section className="finance-card">
        <h2>Report filters</h2>
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => {
            const input = querySchema.safeParse({
              ...v,
              from: utc(v.from),
              to: utc(v.to),
            });
            if (!input.success) {
              form.setError('root', {
                message: input.error.issues.map((i) => i.message).join(' '),
              });
              return;
            }
            setError('');
            setParams({
              kind: input.data.kind,
              provider: input.data.provider,
              from: input.data.from,
              to: input.data.to,
            });
          })}
        >
          <fieldset
            className="finance-fields"
            disabled={q.isFetching || exportState.isLoading}
          >
            <label>
              Report
              <select {...form.register('kind')}>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Provider
              <select {...form.register('provider')}>
                <option value="fake">Simulated</option>
                <option value="paystack_test">Paystack test</option>
                <option value="paystack_live">Paystack live</option>
              </select>
            </label>
            <label>
              From (UTC, inclusive)
              <input
                type="datetime-local"
                step={1}
                {...form.register('from')}
              />
            </label>
            <label>
              To (UTC, exclusive)
              <input type="datetime-local" step={1} {...form.register('to')} />
            </label>
            <p>
              Maximum 31 days. No automatic provider mixing. Balances show
              current source positions regardless of this period, not a
              historical balance.
            </p>
            {form.formState.errors.root && (
              <p role="alert">{form.formState.errors.root.message}</p>
            )}
            <Button type="submit">Load report</Button>
          </fieldset>
        </form>
      </section>
      {attempted && !result.success ? (
        <p role="alert">
          Invalid report filters or cursor. Correct the filters before
          requesting data.
        </p>
      ) : (
        valid && (
          <>
            {q.isFetching && <p role="status">Loading report…</p>}
            {q.isError ? (
              <section className="finance-card" role="alert">
                <p>{reportError(q.error)}</p>
                <Button
                  disabled={q.isFetching}
                  onClick={() => void q.refetch()}
                >
                  Retry report
                </Button>
              </section>
            ) : (
              d && (
                <>
                  <section className="finance-card">
                    <h2>{label(d.kind)} report</h2>
                    <p>{providerLabels[d.provider]}</p>
                    <p>
                      UTC range: {d.from} inclusive to {d.to} exclusive.
                    </p>
                    <p>
                      {d.basis === 'current_source_positions_not_period_flows'
                        ? `Current source positions observed at ${d.observedAt}; these are not period flows.`
                        : 'Persisted source events within the selected period.'}
                    </p>
                    <p>
                      Server totals cover the entire matching result,
                      independently of this page.
                    </p>
                    <dl className="finance-values">
                      {Object.entries(d.totals).map(([key, value]) => (
                        <div key={key}>
                          <dt>{columnLabel(key)}</dt>
                          <dd>
                            {key.endsWith('Minor') ? formatMoney(value) : value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="finance-toolbar">
                      <Button
                        disabled={q.isFetching || exportState.isLoading}
                        onClick={() => void csv(result.data)}
                      >
                        Download complete CSV
                      </Button>
                      <Button
                        disabled={q.isFetching}
                        onClick={() => void q.refetch()}
                      >
                        Refresh report
                      </Button>
                    </div>
                    <p>
                      CSV is server-generated, formula-neutralized and limited
                      to 5,000 rows. Exceeding the limit fails instead of
                      downloading a partial result.
                    </p>
                    {error && <p role="alert">{error}</p>}
                  </section>
                  <section className="finance-card">
                    <h2>Report rows</h2>
                    <p>
                      {d.kind === 'balances'
                        ? 'Complete bounded current-position result.'
                        : 'Up to 50 rows in UUID order, not chronology.'}
                    </p>
                    {!d.items.length ? (
                      <p>No matching source records.</p>
                    ) : (
                      <div
                        className="finance-table-wrap"
                        tabIndex={0}
                        role="region"
                        aria-label="Scrollable report rows"
                      >
                        <table>
                          <thead>
                            <tr>
                              {columns[d.kind].map((c) => (
                                <th key={c} scope="col">
                                  {columnLabel(c)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {d.items.map((row) => (
                              <tr key={row.id}>
                                {columns[d.kind].map((c) => (
                                  <td key={c}>
                                    {row[c] === null
                                      ? 'Not applicable'
                                      : c.endsWith('Minor')
                                        ? formatMoney(row[c] ?? '0')
                                        : row[c]}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <nav className="finance-toolbar" aria-label="Report pages">
                      {result.data.after && (
                        <Link to={page()}>First report page</Link>
                      )}
                      {d.nextCursor && (
                        <Link to={page(d.nextCursor)}>Next report page</Link>
                      )}
                    </nav>
                  </section>
                </>
              )
            )}
          </>
        )
      )}
    </div>
  );
}
