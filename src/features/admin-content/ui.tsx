import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import './content.css';
export function ContentShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="page admin-content">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: 'Admin dashboard', to: '/admin' },
          { label: title },
        ]}
      />
      <nav aria-label="Content tools" className="content-toolbar">
        <Link to="/admin/content">Banners</Link>
        <Link to="/admin/content/reviews">Review moderation</Link>
        <Link to="/admin/content/campaigns">Campaigns</Link>
        <Link to="/admin/content/suppressions">Suppression</Link>
        <Link to="/admin/content/email-jobs">Email status</Link>
      </nav>
      {children}
    </div>
  );
}
export type DraftField = {
  name: string;
  label: string;
  initial?: string;
  options?: readonly string[];
  multiline?: boolean;
  type?: string;
};
const draftSchema = z.object({
  values: z.record(z.string(), z.string()),
  ack: z
    .boolean()
    .refine(Boolean, 'Review the records and consequences before continuing.'),
});
export function ContentForm({
  title,
  fields,
  blocked,
  prepare,
  acknowledge = true,
}: {
  title: string;
  fields: DraftField[];
  blocked: boolean;
  prepare: (v: Record<string, string>) => void;
  acknowledge?: boolean;
}) {
  const initial: Record<string, string> = {};
  for (const f of fields) initial[f.name] = f.initial ?? f.options?.[0] ?? '';
  const form = useForm<z.infer<typeof draftSchema>>({
    resolver: zodResolver(draftSchema),
    defaultValues: { values: initial, ack: !acknowledge },
  });
  return (
    <form
      aria-label={title}
      noValidate
      onSubmit={form.handleSubmit((v) => {
        try {
          prepare(v.values);
        } catch (e) {
          form.setError('root', {
            message:
              e instanceof z.ZodError
                ? e.issues.map((i) => i.message).join(' ')
                : e instanceof Error
                  ? e.message
                  : 'Check the fields.',
          });
        }
      })}
    >
      <fieldset disabled={blocked} className="content-fields">
        <legend>{title}</legend>
        {fields.map((f) => (
          <label key={f.name}>
            {f.label}
            {f.options ? (
              <select {...form.register(`values.${f.name}`)}>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {o.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            ) : f.multiline ? (
              <textarea
                rows={4}
                maxLength={5000}
                {...form.register(`values.${f.name}`)}
              />
            ) : (
              <input
                type={f.type ?? 'text'}
                maxLength={2000}
                {...form.register(`values.${f.name}`)}
              />
            )}
          </label>
        ))}
        {acknowledge && (
          <label className="content-check">
            <input type="checkbox" {...form.register('ack')} />I reviewed
            current records and the consequences of this operation.
          </label>
        )}
        {form.formState.errors.ack && (
          <p role="alert">{form.formState.errors.ack.message}</p>
        )}
        {form.formState.errors.root && (
          <p role="alert">{form.formState.errors.root.message}</p>
        )}
        <Button type="submit">
          {acknowledge ? 'Review ' : ''}
          {title.toLowerCase()}
        </Button>
      </fieldset>
    </form>
  );
}
export function ContentError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <section className="content-card" role="alert">
      <p>{message}</p>
      <Button onClick={retry}>Refresh current records</Button>
    </section>
  );
}
