import { useState } from 'react';
import { Button } from '../../shared/ui/button';
import { label } from '../seller-finance';
import { financeApi, financeError, uncertain } from './api';
import type { Receipt, Operation } from './contracts';
import { OperationPreview } from './ui';
export function assertReadback(receipts: Receipt[], current: Receipt[]) {
  for (const receipt of receipts) {
    if (receipt.record === 'banks') continue;
    const found = current.find(
      (r) => r.record === receipt.record && r.id === receipt.id,
    );
    if (
      !found ||
      (receipt.version !== undefined &&
        (found.version === undefined || found.version < receipt.version)) ||
      (receipt.reference !== undefined &&
        found.reference !== receipt.reference) ||
      (receipt.sellerId !== undefined && found.sellerId !== receipt.sellerId)
    )
      throw new Error('Financial readback unavailable.');
    if (
      found.version === receipt.version &&
      ((receipt.status !== undefined && found.status !== receipt.status) ||
        (receipt.approvedMinor !== undefined &&
          found.approvedMinor !== receipt.approvedMinor) ||
        (receipt.sellerBps !== undefined &&
          found.sellerBps !== receipt.sellerBps))
    )
      throw new Error('Financial readback does not match.');
  }
  return current;
}
export function useFinanceAction(
  scope: string,
  revision: string,
  readback: (
    receipts: Receipt[],
    remember: (current: Receipt[]) => void,
  ) => Promise<string>,
) {
  const [operate] = financeApi.useOperateMutation();
  const [op, setOp] = useState<Operation>(),
    [retry, setRetry] = useState<Operation>(),
    [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [barrier, setBarrier] = useState<string>(),
    [receipts, setReceipts] = useState<Receipt[]>([]),
    [epoch, setEpoch] = useState(0);
  const blocked =
    busy || locked || (barrier !== undefined && barrier !== revision);
  async function run(intent: Operation) {
    setBusy(true);
    setOp(undefined);
    setRetry(undefined);
    setMessage('');
    try {
      const receipt = await operate({ scope, op: intent }).unwrap();
      const next = [
        ...receipts.filter(
          (r) => r.record !== receipt.record || r.id !== receipt.id,
        ),
        receipt,
      ];
      setReceipts(next);
      setLocked(true);
      setBarrier(await readback(next, setReceipts));
      setLocked(false);
      setEpoch((v) => v + 1);
      setMessage(
        'Financial operation recorded. Current data has been refreshed.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(financeError(error));
      if (intent.kind === 'create' && uncertain(error)) setRetry(intent);
    } finally {
      setBusy(false);
    }
  }
  async function recover() {
    setBusy(true);
    setOp(undefined);
    setMessage('');
    try {
      if (retry)
        throw new Error(
          'Recover the exact saved payout request before creating another.',
        );
      setBarrier(await readback(receipts, setReceipts));
      setLocked(false);
      setRetry(undefined);
      setEpoch((v) => v + 1);
      setMessage('Current finance data loaded. Review before another action.');
    } catch (error) {
      setLocked(true);
      setMessage(financeError(error));
    } finally {
      setBusy(false);
    }
  }
  const panel = (
    <>
      <div className="finance-toolbar">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void recover()}
        >
          Refresh finance records
        </Button>
      </div>
      {busy && <p role="status">Reading financial outcome…</p>}
      {message && !busy && (
        <section className="finance-card" role={locked ? 'alert' : 'status'}>
          <p>{message}</p>
          {locked && (
            <>
              <p>
                Further financial operations are locked. Refresh and
                investigate; do not blindly repeat a money operation.
              </p>
              {retry && (
                <Button disabled={busy} onClick={() => void run(retry)}>
                  Retry same payout request
                </Button>
              )}
            </>
          )}
        </section>
      )}
      {op && (
        <section
          className="finance-card finance-confirm"
          role="group"
          aria-label="Confirm financial operation"
        >
          <h2>Confirm {label(op.kind)}</h2>
          <OperationPreview op={op} />
          <p>
            {op.kind === 'create'
              ? 'This reserves eligible source earnings for separate finance approval. It does not prove a transfer.'
              : op.kind === 'payout'
                ? 'A different finance user must decide. Approval can enable a supervised worker to transfer funds; rejection is allowed only before submission.'
                : op.kind === 'reconcile'
                  ? 'This may submit an approved, unsubmitted payout or verify its original reference. It respects server leases/backoff; pending or review is not success.'
                  : op.kind === 'recovery'
                    ? 'This changes the approved offset against future eligible sources, not a bank debit. Target and already-applied limits are enforced again by the server.'
                    : op.kind === 'commission'
                      ? 'Only future orders use this new rate. Historical snapshots and refunds do not change.'
                      : 'Beneficiary matching is not identity verification. No full account number or recipient secret is shown.'}
          </p>
          <div className="finance-toolbar">
            <Button disabled={blocked} onClick={() => void run(op)}>
              Confirm financial operation
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOp(undefined);
                setEpoch((v) => v + 1);
              }}
            >
              Cancel financial operation
            </Button>
          </div>
        </section>
      )}
    </>
  );
  return {
    blocked,
    busy,
    epoch,
    panel,
    confirming: !!op,
    prepare: (intent: Operation) => {
      if (!blocked) {
        setMessage('');
        setOp(intent);
      }
    },
    recover,
  };
}
