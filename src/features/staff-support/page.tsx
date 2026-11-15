import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSession } from '../auth';
import {
  supportApi,
  orderedMessages,
  messageInputSchema,
} from '../support/data';
import type { Thread } from '../support/data';
import { uncertainChange } from '../basket/errors';
import { threadDecision } from '../admin-content/contracts';
import { ContentForm } from '../admin-content/ui';
import { staffSupportApi, staffSupportError } from './api';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import '../admin-content/content.css';
export function StaffSupportPage() {
  const { user } = useSession();
  return user?.verified &&
    (user.role === 'administrator' || user.role === 'support') ? (
    <Workspace
      key={user.id}
      scope={user.id}
      base={user.role === 'administrator' ? '/admin/support' : '/staff/support'}
    />
  ) : null;
}
function Workspace({ scope, base }: { scope: string; base: string }) {
  const { id } = useParams(),
    [params, setParams] = useSearchParams(),
    after = params.get('after') ?? undefined,
    status = params.get('status') ?? 'all',
    assigned = params.get('assigned') ?? 'all';
  const valid =
    (id === undefined || z.uuid().safeParse(id).success) &&
    (after === undefined || z.uuid().safeParse(after).success) &&
    ['all', 'open', 'closed'].includes(status) &&
    ['all', 'mine', 'unassigned'].includes(assigned);
  const q = staffSupportApi.useQueueQuery(
    { scope, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const path = (threadId?: string, cursor: string | null = after ?? null) =>
    `${base}${threadId ? `/${threadId}` : ''}?${new URLSearchParams({ status, assigned, ...(cursor ? { after: cursor } : {}) })}`;
  const rows =
    q.currentData?.items.filter(
      (t) =>
        (status === 'all' || t.status === status) &&
        (assigned === 'all' ||
          (assigned === 'mine'
            ? t.assignedTo === scope
            : t.assignedTo === null)),
    ) ?? [];
  return (
    <div className="page admin-content">
      <PageHeader
        title="Support inbox"
        description="Shared company conversations. Assignment routes work; it does not restrict staff visibility."
        breadcrumbs={[
          { label: scope ? 'Workspace' : 'Home', to: base },
          { label: 'Support' },
        ]}
      />
      {!valid ? (
        <p role="alert">Invalid conversation link or page filter.</p>
      ) : q.isError ? (
        <section role="alert" className="content-card">
          <p>{staffSupportError(q.error)}</p>
          <Button onClick={() => void q.refetch()}>Retry support queue</Button>
        </section>
      ) : (
        <div className="content-grid">
          <aside className="content-card">
            <h2>Conversations</h2>
            <p>
              Up to 50 conversations in UUID order, not chronology. Filters
              apply to this page only. No SLA, unread count or customer
              directory is available.
            </p>
            {[
              ['status', 'Status on this page', ['all', 'open', 'closed']],
              [
                'assigned',
                'Assignment on this page',
                ['all', 'mine', 'unassigned'],
              ],
            ].map(([name, label, options]) => (
              <label key={String(name)}>
                {String(label)}
                <select
                  value={name === 'status' ? status : assigned}
                  onChange={(e) => {
                    const p = new URLSearchParams(params);
                    p.set(String(name), e.target.value);
                    setParams(p);
                  }}
                >
                  {Array.isArray(options) &&
                    options.map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
            ))}
            <div className="content-toolbar">
              <Button disabled={q.isFetching} onClick={() => void q.refetch()}>
                Refresh queue
              </Button>
            </div>
            {q.isLoading ? (
              <p role="status">Loading queue…</p>
            ) : (
              <>
                <ul>
                  {rows.map((t) => (
                    <li key={t.id}>
                      <Link to={path(t.id)}>{t.subject}</Link>
                      <p>
                        {t.status} · Owner {t.ownerId} · Assigned{' '}
                        {t.assignedTo ?? 'Unassigned'}
                      </p>
                    </li>
                  ))}
                </ul>
                {!rows.length && <p>No matching conversations on this page.</p>}
              </>
            )}
            <nav className="content-toolbar" aria-label="Support queue pages">
              {after && (
                <Link to={path(undefined, null)}>First queue page</Link>
              )}
              {q.currentData?.nextCursor && (
                <Link to={path(undefined, q.currentData.nextCursor)}>
                  Next queue page
                </Link>
              )}
            </nav>
          </aside>
          {id ? (
            <Conversation key={`${scope}:${id}`} scope={scope} id={id} />
          ) : (
            <section className="content-card">
              <h2>Select a conversation</h2>
              <p>
                Open a customer or seller conversation to reply, assign or close
                it. Staff cannot create owner conversations. Do not collect
                passwords, card details or identity documents.
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
function Conversation({ scope, id }: { scope: string; id: string }) {
  const owner = { scope, id },
    q = staffSupportApi.useThreadQuery(owner, {
      refetchOnMountOrArgChange: true,
    }),
    h = supportApi.useSupportHistoryInfiniteQuery(owner, {
      skip: !q.currentData || q.isError,
      refetchOnMountOrArgChange: true,
    }),
    [send, sending] = supportApi.useSendSupportMessageMutation(),
    [decide, deciding] = staffSupportApi.useDecideMutation();
  const form = useForm<z.infer<typeof messageInputSchema>>({
    resolver: zodResolver(messageInputSchema),
    defaultValues: { body: '' },
  });
  const [retry, setRetry] = useState<{
      scope: string;
      id: string;
      clientId: string;
      body: string;
    }>(),
    [intent, setIntent] = useState<{
      body: z.infer<typeof threadDecision>;
      subject: string;
    }>(),
    [floor, setFloor] = useState<Thread>(),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [epoch, setEpoch] = useState(0),
    [refreshing, setRefreshing] = useState(false);
  const d = q.currentData,
    blocked =
      locked ||
      !!retry ||
      q.isFetching ||
      h.isFetching ||
      h.isError ||
      sending.isLoading ||
      deciding.isLoading ||
      refreshing ||
      !!(
        floor &&
        d &&
        (d.version < floor.version ||
          (d.version === floor.version &&
            (d.status !== floor.status || d.assignedTo !== floor.assignedTo)))
      );
  async function refresh(expected = floor) {
    setRefreshing(true);
    setIntent(undefined);
    try {
      const fresh = await q.refetch().unwrap();
      if (
        expected &&
        (fresh.version < expected.version ||
          (fresh.version === expected.version &&
            (fresh.status !== expected.status ||
              fresh.assignedTo !== expected.assignedTo)))
      )
        throw new Error('Stale readback.');
      setFloor(fresh);
      if (!h.isUninitialized) await h.refetch().unwrap();
      if (!retry) setLocked(false);
      setEpoch((v) => v + 1);
      setMessage('Current conversation loaded. Review before another action.');
    } catch (e) {
      setLocked(true);
      setMessage(staffSupportError(e));
    } finally {
      setRefreshing(false);
    }
  }
  async function submit(body: string) {
    const op = retry ?? { scope, id, clientId: crypto.randomUUID(), body };
    setMessage('');
    try {
      await send(op).unwrap();
      setRetry(undefined);
      form.reset();
      setMessage(
        'Reply saved. This does not prove recipient delivery or reading.',
      );
    } catch (e) {
      if (uncertainChange(e)) setRetry(op);
      else setLocked(true);
      setMessage(staffSupportError(e));
    }
  }
  async function confirm() {
    if (!intent) return;
    const op = intent;
    setIntent(undefined);
    setMessage('');
    setLocked(true);
    try {
      const r = await decide({ scope, id, body: op.body }).unwrap();
      setFloor(r);
      await refresh(r);
    } catch (e) {
      setLocked(true);
      setMessage(staffSupportError(e));
    }
  }
  if (q.isError)
    return (
      <section className="content-card" role="alert">
        <p>{staffSupportError(q.error)}</p>
        <Button onClick={() => void refresh()}>Refresh conversation</Button>
      </section>
    );
  if (!d) return <p role="status">Loading conversation…</p>;
  const messages = orderedMessages(
    h.isError ? [] : (h.currentData?.pages ?? []),
  );
  return (
    <section className="content-card" aria-label="Staff conversation">
      <h2>{d.subject}</h2>
      <p>
        Owner {d.ownerId} · {d.status} · Version {d.version}
      </p>
      <p>Assigned to {d.assignedTo ?? 'Unassigned'}</p>
      <Button
        disabled={
          sending.isLoading ||
          deciding.isLoading ||
          refreshing ||
          q.isFetching ||
          h.isFetching
        }
        onClick={() => void refresh()}
      >
        Refresh conversation
      </Button>
      {message && <p role={locked || retry ? 'alert' : 'status'}>{message}</p>}
      {locked && (
        <p>
          Further operations are locked. Refresh and review; never repeat an old
          assignment or status change blindly.
        </p>
      )}
      {h.isError ? (
        <p role="alert">
          Message history unavailable. Refresh before replying.
        </p>
      ) : (
        <>
          <ol aria-label="Message history">
            {messages.map((m) => (
              <li key={m.id}>
                <strong>
                  {m.authorId === scope
                    ? 'You'
                    : m.authorId === d.ownerId
                      ? 'Customer / seller'
                      : 'Staff'}
                </strong>
                <p className="content-message">{m.body}</p>
                <small>Message {m.id}</small>
              </li>
            ))}
          </ol>
          {!h.isFetching && !messages.length && <p>No messages recorded.</p>}
          {h.hasNextPage && (
            <Button
              disabled={h.isFetching}
              onClick={() => void h.fetchNextPage()}
            >
              Load more messages
            </Button>
          )}
        </>
      )}
      <p>
        Messages are plain text. Refresh to load replies; no live delivery or
        read receipts are claimed.
      </p>
      <form
        aria-label="Staff reply"
        noValidate
        onSubmit={form.handleSubmit((v) => void submit(v.body))}
      >
        <fieldset
          className="content-fields"
          disabled={blocked || !!intent || d.status !== 'open'}
        >
          <label>
            Reply
            <textarea rows={4} {...form.register('body')} />
          </label>
          {form.formState.errors.body && (
            <p role="alert">{form.formState.errors.body.message}</p>
          )}
          <Button type="submit">Send reply</Button>
        </fieldset>
      </form>
      {retry && (
        <Button
          disabled={sending.isLoading || q.isError}
          onClick={() => void submit(retry.body)}
        >
          Retry same reply
        </Button>
      )}
      {d.status === 'closed' && (
        <p>Reopen the conversation before sending a new reply.</p>
      )}
      {!intent ? (
        <ContentForm
          key={`${d.version}-${epoch}`}
          title="Conversation change"
          blocked={blocked || d.version >= 4294967295}
          fields={[
            {
              name: 'status',
              label: 'Conversation status',
              options: ['open', 'closed'],
              initial: d.status,
            },
            {
              name: 'assignedTo',
              label: 'Assigned staff ID (blank means unassigned)',
              initial: d.assignedTo ?? '',
            },
          ]}
          prepare={(v) =>
            setIntent({
              subject: d.subject,
              body: threadDecision.parse({
                status: v.status,
                assignedTo: v.assignedTo ? z.uuid().parse(v.assignedTo) : null,
                expectedVersion: d.version,
              }),
            })
          }
        />
      ) : (
        <section
          className="content-card content-confirm"
          role="group"
          aria-label="Confirm conversation change"
        >
          <p>
            {intent.subject}: {intent.body.status} · Assigned{' '}
            {intent.body.assignedTo ?? 'Unassigned'} · Version{' '}
            {intent.body.expectedVersion}
          </p>
          <p>
            Assignee must be a verified support or administrator account. The
            shared queue stays visible to other support staff.
          </p>
          <Button
            disabled={blocked || intent.body.expectedVersion !== d.version}
            onClick={() => void confirm()}
          >
            Confirm conversation change
          </Button>
          <Button
            onClick={() => {
              setIntent(undefined);
              setEpoch((v) => v + 1);
            }}
          >
            Cancel operation
          </Button>
        </section>
      )}
    </section>
  );
}
