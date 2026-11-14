import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSession } from '../auth';
import { uncertainChange } from '../basket/errors';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { supportApi, supportError } from './api';
import {
  subjectSchema,
  messageInputSchema,
  orderedMessages,
} from './contracts';
import type { ThreadOwner } from './contracts';
import './support.css';

export function SupportPage() {
  const session = useSession(),
    { id } = useParams();
  return (
    <div className="store-container support-page">
      <PageHeader
        title="Help & support"
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Support' }]}
      />
      {session.pending ? (
        <p role="status">Checking your account…</p>
      ) : session.accountUnavailable ? (
        <div role="alert">
          <p>We could not verify your account.</p>
          <Button onClick={session.retryAccount}>Retry account</Button>
        </div>
      ) : !session.user ? (
        <section className="support-card">
          <h2>Sign in for support messaging</h2>
          <p>
            Guest order credentials do not provide messaging access. Keep your
            guest order tab open while signing in.
          </p>
          <Link
            to={`/login?returnTo=${encodeURIComponent(id ? `/support/${id}` : '/support')}`}
          >
            Sign in to support
          </Link>
        </section>
      ) : session.user.role !== 'customer' ? (
        <p role="alert">
          Customer support messaging is available to customer accounts. Staff
          tools are outside this area.
        </p>
      ) : id && !z.uuid().safeParse(id).success ? (
        <p role="alert">Enter a valid conversation ID.</p>
      ) : (
        <SupportWorkspace
          key={session.user.id}
          scope={session.user.id}
          id={id}
        />
      )}
    </div>
  );
}
function SupportWorkspace({ scope, id }: { scope: string; id?: string }) {
  const navigate = useNavigate();
  const threads = supportApi.useSupportThreadsInfiniteQuery(scope, {
    refetchOnMountOrArgChange: true,
  });
  const [create, creating] = supportApi.useCreateSupportThreadMutation();
  const form = useForm<z.infer<typeof subjectSchema>>({
    resolver: zodResolver(subjectSchema),
    defaultValues: { subject: '' },
  });
  const [intent, setIntent] = useState<{
    scope: string;
    clientId: string;
    subject: string;
  }>();
  const [message, setMessage] = useState('');
  const list = [
    ...new Map(
      threads.currentData?.pages
        .flatMap((page) => page.items)
        .map((thread) => [thread.id, thread]),
    ).values(),
  ];
  async function submit(subject: string) {
    const prepared = intent ?? {
      scope,
      clientId: crypto.randomUUID(),
      subject,
    };
    setIntent(prepared);
    setMessage('');
    try {
      const thread = await create(prepared).unwrap();
      setIntent(undefined);
      form.reset();
      void navigate(`/support/${thread.id}`);
    } catch (error) {
      if (!uncertainChange(error)) setIntent(undefined);
      setMessage(supportError(error));
    }
  }
  return (
    <>
      <p>
        Company support conversations are private to your account. Messages are
        saved by the server; saved does not mean delivered or read by an agent.
        Use refresh to check for replies.
      </p>
      <div className="support-layout">
        <aside className="support-card" aria-label="Conversations">
          <h2>Your conversations</h2>
          {threads.isLoading && <p role="status">Loading conversations…</p>}
          {threads.isError && <p role="alert">{supportError(threads.error)}</p>}
          <Button
            variant="secondary"
            disabled={threads.isFetching}
            onClick={() => void threads.refetch()}
          >
            Refresh conversations
          </Button>
          {!threads.isLoading && !threads.isError && list.length === 0 && (
            <p>No conversations yet.</p>
          )}
          <ul className="support-threads">
            {list.map((thread) => (
              <li key={thread.id}>
                <Link
                  to={`/support/${thread.id}`}
                  aria-current={id === thread.id ? 'page' : undefined}
                >
                  {thread.subject}
                  <small>{thread.status === 'open' ? 'Open' : 'Closed'}</small>
                </Link>
              </li>
            ))}
          </ul>
          {threads.hasNextPage && (
            <Button
              variant="secondary"
              disabled={threads.isFetching}
              onClick={() => void threads.fetchNextPage()}
            >
              More conversations
            </Button>
          )}
          <form
            noValidate
            className="support-form"
            onSubmit={form.handleSubmit(({ subject }) => submit(subject))}
          >
            <h3>New conversation</h3>
            <Field
              label="Subject"
              {...form.register('subject')}
              disabled={Boolean(intent) || creating.isLoading}
              error={form.formState.errors.subject?.message}
            />
            <Button
              type="submit"
              disabled={creating.isLoading || Boolean(intent)}
            >
              {creating.isLoading ? 'Creating…' : 'Start conversation'}
            </Button>
          </form>
          {message && <p role="alert">{message}</p>}
          {intent && !creating.isLoading && (
            <>
              <p>Keep this page open until recovery finishes.</p>
              <Button onClick={() => void submit(intent.subject)}>
                Retry same conversation request
              </Button>
            </>
          )}
        </aside>
        {id ? (
          <Conversation key={`${scope}:${id}`} owner={{ scope, id }} />
        ) : (
          <section className="support-card">
            <h2>How can we help?</h2>
            <p>
              Choose a conversation or start one with a short subject. For an
              order question, include the order ID in your message. Do not send
              passwords, payment-card data or identity documents.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
function Conversation({ owner }: { owner: ThreadOwner }) {
  const thread = supportApi.useSupportThreadQuery(owner, {
    refetchOnMountOrArgChange: true,
  });
  const history = supportApi.useSupportHistoryInfiniteQuery(owner, {
    skip: !thread.currentData || thread.isError,
    refetchOnMountOrArgChange: true,
  });
  const [send, sending] = supportApi.useSendSupportMessageMutation();
  const [reopen, reopening] = supportApi.useReopenSupportThreadMutation();
  const form = useForm<z.infer<typeof messageInputSchema>>({
    resolver: zodResolver(messageInputSchema),
    defaultValues: { body: '' },
  });
  const [intent, setIntent] = useState<
    ThreadOwner & { clientId: string; body: string }
  >();
  const [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const messages = orderedMessages(history.currentData?.pages ?? []);
  async function submit(body: string) {
    const prepared = intent ?? {
      ...owner,
      clientId: crypto.randomUUID(),
      body,
    };
    setIntent(prepared);
    setNotice('');
    setError('');
    try {
      await send(prepared).unwrap();
      setIntent(undefined);
      form.reset();
      setNotice(
        'Message saved. This does not confirm delivery or that support has read it. Load remaining history if it is not visible yet.',
      );
    } catch (failure) {
      if (!uncertainChange(failure)) setIntent(undefined);
      setError(supportError(failure));
    }
  }
  if (thread.isLoading) return <p role="status">Loading conversation…</p>;
  const detail = thread.currentData;
  if (thread.isError || !detail)
    return (
      <section className="support-card" role="alert">
        <p>{supportError(thread.error)}</p>
        <Button onClick={() => void thread.refetch()}>
          Retry conversation
        </Button>
      </section>
    );
  return (
    <section
      className="support-card support-conversation"
      aria-label="Support conversation"
    >
      <header>
        <h2>{detail.subject}</h2>
        <p>
          TestStore support · {detail.status === 'open' ? 'Open' : 'Closed'}
        </p>
      </header>
      <Button
        variant="secondary"
        disabled={thread.isFetching || history.isFetching}
        onClick={() => {
          void thread.refetch();
          if (!history.isUninitialized) void history.refetch();
        }}
      >
        Refresh messages
      </Button>
      {history.isLoading && <p role="status">Loading messages…</p>}
      {history.isError && <p role="alert">{supportError(history.error)}</p>}
      {!history.isLoading && !history.isError && messages.length === 0 && (
        <p>No messages yet.</p>
      )}
      <ol className="support-messages" aria-label="Message history">
        {messages.map((item) => (
          <li
            key={item.id}
            className={
              item.authorId === owner.scope ? 'support-message--own' : ''
            }
          >
            <small>{item.authorId === owner.scope ? 'You' : 'Support'}</small>
            <p>{item.body}</p>
          </li>
        ))}
      </ol>
      {history.hasNextPage && (
        <Button
          variant="secondary"
          disabled={history.isFetching}
          onClick={() => void history.fetchNextPage()}
        >
          Load more messages
        </Button>
      )}
      {detail.status === 'closed' && (
        <div className="support-closed">
          <p>This conversation is closed. Reopen it to send a new message.</p>
          <Button
            disabled={reopening.isLoading || thread.isFetching}
            onClick={() => {
              setError('');
              void reopen({
                ...owner,
                expectedVersion: detail.version,
              })
                .unwrap()
                .catch((failure: unknown) => setError(supportError(failure)));
            }}
          >
            Reopen conversation
          </Button>
        </div>
      )}
      <form
        noValidate
        className="support-form"
        onSubmit={form.handleSubmit(({ body }) => submit(body))}
      >
        <div className="field">
          <label htmlFor="support-message">Your message</label>
          <textarea
            id="support-message"
            rows={3}
            {...form.register('body')}
            disabled={
              Boolean(intent) || sending.isLoading || detail.status === 'closed'
            }
            aria-invalid={Boolean(form.formState.errors.body)}
            aria-describedby={
              form.formState.errors.body ? 'support-message-error' : undefined
            }
          />
          {form.formState.errors.body && (
            <p id="support-message-error" className="field-error" role="alert">
              {form.formState.errors.body.message}
            </p>
          )}
        </div>
        <Button
          type="submit"
          disabled={
            Boolean(intent) || sending.isLoading || detail.status === 'closed'
          }
        >
          {sending.isLoading ? 'Saving message…' : 'Send message'}
        </Button>
      </form>
      {intent && !sending.isLoading && (
        <>
          <p>
            Keep this conversation open until recovery finishes. Retrying sends
            the same request.
          </p>
          <Button onClick={() => void submit(intent.body)}>
            Retry same message
          </Button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
