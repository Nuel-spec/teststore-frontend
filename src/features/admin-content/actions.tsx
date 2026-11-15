import { useState } from 'react';
import { Button } from '../../shared/ui/button';
import { contentApi, contentError, uncertain } from './api';
import type { ContentOperation, Receipt } from './contracts';
export function useContentAction(
  scope: string,
  revision: string,
  readback: (r?: Receipt) => Promise<void>,
  refreshable = true,
) {
  const [operate] = contentApi.useContentOperationMutation();
  const [intent, setIntent] = useState<{
      op: ContentOperation;
      revision: string;
    }>(),
    [retry, setRetry] = useState<ContentOperation>(),
    [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [saved, setSaved] = useState<Receipt>(),
    [epoch, setEpoch] = useState(0);
  const blocked = busy || locked;
  async function run(op: ContentOperation) {
    setBusy(true);
    setIntent(undefined);
    setRetry(undefined);
    setMessage('');
    try {
      const r = await operate({ scope, op }).unwrap();
      setSaved(r);
      setLocked(true);
      await readback(r);
      setLocked(false);
      setEpoch((v) => v + 1);
      setMessage(
        op.kind === 'suppress'
          ? 'Suppression acknowledged. No preference read for another user is available.'
          : 'Operation recorded. Current records refreshed.',
      );
    } catch (e) {
      setLocked(true);
      setMessage(contentError(e));
      if (op.kind === 'create' && uncertain(e)) setRetry(op);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setBusy(true);
    setIntent(undefined);
    try {
      if (retry) throw new Error('Resolve the saved creation first.');
      await readback(saved);
      setLocked(false);
      setEpoch((v) => v + 1);
      setMessage('Current records loaded. Review before another operation.');
    } catch (e) {
      setLocked(true);
      setMessage(contentError(e));
    } finally {
      setBusy(false);
    }
  }
  const panel = (
    <>
      <Button
        disabled={busy || !refreshable}
        variant="secondary"
        onClick={() => void refresh()}
      >
        Refresh current records
      </Button>
      {message && (
        <section role={locked ? 'alert' : 'status'} className="content-card">
          <p>{message}</p>
          {locked && (
            <p>
              Further operations are locked. Investigate the outcome before
              another change.
            </p>
          )}
          {retry && (
            <Button disabled={busy} onClick={() => void run(retry)}>
              Retry same campaign creation
            </Button>
          )}
        </section>
      )}
      {saved && (
        <p role="status">
          Confirmed record {saved.id} · {saved.status}
          {saved.version !== undefined ? ` · Version ${saved.version}` : ''}
        </p>
      )}
      {intent && (
        <section
          className="content-card content-confirm"
          role="group"
          aria-label="Confirm content operation"
        >
          <h2>Confirm operation</h2>
          {intent.op.kind === 'banner' ? (
            <>
              <p>
                {intent.op.body.title} · {intent.op.body.status}
              </p>
              <p className="content-message">{intent.op.body.body}</p>
              <p>
                Image {intent.op.body.imageId} · {intent.op.body.targetType}{' '}
                {intent.op.body.targetId}
              </p>
              <p>
                UTC schedule: {intent.op.body.startsAt ?? 'No start'} to{' '}
                {intent.op.body.endsAt ?? 'No end'} (exclusive).
              </p>
              <p>
                Publishing affects storefront eligibility; target and image
                visibility are checked by the server.
              </p>
            </>
          ) : intent.op.kind === 'moderate' ? (
            <p>
              Review {intent.op.id}: {intent.op.body.decision} ·{' '}
              {intent.op.body.reasonCode.replaceAll('_', ' ')} · Version{' '}
              {intent.op.body.expectedVersion}. Moderation must depend on
              content, not a positive rating.
            </p>
          ) : intent.op.kind === 'create' ? (
            <>
              <p>{intent.op.body.subject}</p>
              <p className="content-message">{intent.op.body.body}</p>
              <p>
                This creates immutable campaign content. Saved subject/body
                cannot be read or edited through this API. Retain approved
                content in your operational records.
              </p>
            </>
          ) : intent.op.kind === 'dispatch' ? (
            <p>
              Dispatch campaign {intent.op.id} at version{' '}
              {intent.op.body.expectedVersion}. This freezes up to 500 verified,
              opted-in, unsuppressed recipients once and queues delivery. It
              does not prove email acceptance or reading. Live marketing
              transport requires separate operational approval.
            </p>
          ) : (
            <p>
              Hard-suppress user {intent.op.body.userId}. There is no
              unsuppression endpoint. This prevents future marketing
              authorization, but cannot recall an already-authorized message.
            </p>
          )}
          <div className="content-toolbar">
            <Button
              disabled={blocked || intent.revision !== revision}
              onClick={() => void run(intent.op)}
            >
              Confirm content operation
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setIntent(undefined);
                setEpoch((v) => v + 1);
              }}
            >
              Cancel operation
            </Button>
          </div>
          {intent.revision !== revision && (
            <p role="alert">Records changed. Cancel and review current data.</p>
          )}
        </section>
      )}
    </>
  );
  return {
    blocked,
    busy,
    epoch,
    panel,
    confirming: !!intent,
    prepare: (op: ContentOperation) => {
      if (!blocked) {
        setMessage('');
        setIntent({ op, revision });
      }
    },
  };
}
