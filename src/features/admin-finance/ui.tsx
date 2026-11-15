import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ReactNode } from 'react';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { formatMoney, label } from '../seller-finance';
import { financeError } from './api';
import type { Operation } from './contracts';
import './finance.css';
export function FinancePage({
  title,
  base,
  children,
}: {
  title: string;
  base: string;
  children: ReactNode;
}) {
  return (
    <div className="page staff-finance">
      <PageHeader
        title={title}
        description="Source-linked NGN finance. Review provider mode and current records before any decision."
        breadcrumbs={[
          {
            label: base.startsWith('/admin') ? 'Admin dashboard' : 'Finance',
            to: base.startsWith('/admin') ? '/admin' : '/finance',
          },
          { label: title },
        ]}
      />
      <nav className="finance-toolbar" aria-label="Staff finance">
        <Link to={base}>Payouts</Link>
        <Link to={`${base}/earnings`}>Seller earnings</Link>
        <Link to={`${base}/banks`}>Bank review</Link>
        <Link to={`${base}/commission`}>Commission</Link>
        <Link
          to={base.startsWith('/admin') ? '/admin/reports' : '/finance/reports'}
        >
          Reports
        </Link>
        {base.startsWith('/admin') && (
          <Link to={`${base}/payouts/new`}>Request payout</Link>
        )}
      </nav>
      {children}
    </div>
  );
}
export function ErrorCard({
  error,
  busy,
  retry,
}: {
  error: unknown;
  busy: boolean;
  retry: () => void;
}) {
  return (
    <section className="finance-card" role="alert">
      <p>{financeError(error)}</p>
      <Button disabled={busy} onClick={retry}>
        Retry finance data
      </Button>
    </section>
  );
}
export function OperationPreview({ op }: { op: Operation }) {
  return (
    <dl className="finance-values">
      {'id' in op && (
        <div>
          <dt>Record ID</dt>
          <dd>{op.id}</dd>
        </div>
      )}
      {'sellerId' in op && (
        <div>
          <dt>Seller ID</dt>
          <dd>{op.sellerId}</dd>
        </div>
      )}
      {op.kind === 'create' && (
        <>
          <div>
            <dt>Seller ID</dt>
            <dd>{op.body.sellerId}</dd>
          </div>
          <div>
            <dt>Requested amount</dt>
            <dd>{formatMoney(op.body.amountMinor)}</dd>
          </div>
          <div>
            <dt>Selected sources</dt>
            <dd>
              {op.body.suborderIds?.join(', ') ??
                'Server-selected eligible sources'}
            </dd>
          </div>
        </>
      )}
      {'decision' in op.body && (
        <div>
          <dt>Decision</dt>
          <dd>{label(op.body.decision)}</dd>
        </div>
      )}
      {'expectedVersion' in op.body && (
        <div>
          <dt>Expected version</dt>
          <dd>{op.body.expectedVersion}</dd>
        </div>
      )}
      {op.kind === 'commission' && (
        <div>
          <dt>Seller commission</dt>
          <dd>
            {op.body.sellerBps} basis points (
            {(op.body.sellerBps / 100).toFixed(2)}%)
          </dd>
        </div>
      )}
      {op.kind === 'recovery' && (
        <div>
          <dt>Approval amount</dt>
          <dd>
            {formatMoney(
              op.body.decision === 'rejected' ? 0 : op.body.amountMinor,
            )}
          </dd>
        </div>
      )}
      {'reference' in op && (
        <div>
          <dt>Original transfer reference</dt>
          <dd>{op.reference}</dd>
        </div>
      )}
    </dl>
  );
}
export type InputField = {
  name: string;
  label: string;
  initial?: string;
  type?: string;
  options?: readonly string[];
};
const draft = z.object({
  values: z.record(z.string(), z.string()),
  ack: z
    .boolean()
    .refine(
      Boolean,
      'Acknowledge the current financial records and provider mode.',
    ),
});
export function FinancialForm({
  title,
  fields,
  blocked,
  build,
  prepare,
}: {
  title: string;
  fields: InputField[];
  blocked: boolean;
  build: (values: Record<string, string>) => Operation;
  prepare: (op: Operation) => void;
}) {
  const initial: Record<string, string> = {};
  for (const field of fields)
    initial[field.name] = field.initial ?? field.options?.[0] ?? '';
  const form = useForm<z.infer<typeof draft>>({
    resolver: zodResolver(draft),
    defaultValues: { values: initial, ack: false },
  });
  return (
    <form
      noValidate
      aria-label={title}
      onSubmit={form.handleSubmit((v) => {
        try {
          prepare(build(v.values));
        } catch (error) {
          form.setError('root', {
            message:
              error instanceof z.ZodError
                ? error.issues.map((i) => i.message).join(' ')
                : 'Check the financial fields.',
          });
        }
      })}
    >
      <fieldset className="finance-fields" disabled={blocked}>
        <legend>{title}</legend>
        {fields.map((f) => (
          <label key={f.name}>
            {f.label}
            {f.options ? (
              <select {...form.register(`values.${f.name}`)}>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {label(o)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type ?? 'text'}
                maxLength={5000}
                {...form.register(`values.${f.name}`)}
              />
            )}
          </label>
        ))}
        <label className="finance-check">
          <input type="checkbox" {...form.register('ack')} />I reviewed current
          records, provider mode and financial consequences.
        </label>
        {form.formState.errors.ack && (
          <p role="alert">{form.formState.errors.ack.message}</p>
        )}
        {form.formState.errors.root && (
          <p role="alert">{form.formState.errors.root.message}</p>
        )}
        <Button type="submit">Review {title.toLowerCase()}</Button>
      </fieldset>
    </form>
  );
}
