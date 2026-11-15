import { useFinanceAction, assertReadback } from './actions';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  useNavigate,
  useParams,
  useSearchParams,
  Link,
} from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import { formatMoney, label, providerLabels } from '../seller-finance';
import type { Payout, Bank } from '../seller-finance';
import { financeApi } from './api';
import {
  commissionInput,
  decision,
  payoutCreate,
  recoveryInput,
  moneyInput,
  toMinor,
} from './contracts';
import type { Receipt } from './contracts';
import { useStaff } from './owner';
import { FinancePage, ErrorCard, FinancialForm } from './ui';

type Staff = NonNullable<ReturnType<typeof useStaff>>;
const payoutReceipt = (p: Payout): Receipt => ({
  record: 'payout',
  id: p.id,
  sellerId: p.sellerId,
  reference: p.reference,
  version: p.version,
  status: p.status,
});
const bankReceipt = (b: Bank): Receipt => ({
  record: 'bank',
  id: b.id,
  sellerId: b.sellerId,
  version: b.version,
  status: b.status,
});
const signature = (values: Receipt[]) => JSON.stringify(values);
function Invalid() {
  return <p role="alert">This financial record link is invalid.</p>;
}
export function StaffFinancePage() {
  const staff = useStaff();
  return staff ? <PayoutList key={staff.scope} staff={staff} /> : null;
}
function PayoutList({ staff }: { staff: Staff }) {
  const [params, setParams] = useSearchParams(),
    after = params.get('after') ?? undefined,
    status = params.get('status') ?? 'all';
  const valid =
    (after === undefined || z.uuid().safeParse(after).success) &&
    (status === 'all' ||
      z
        .enum([
          'requested',
          'approved',
          'submitting',
          'pending',
          'succeeded',
          'review',
          'rejected',
          'failed',
          'abandoned',
          'blocked',
          'reversed',
        ])
        .safeParse(status).success);
  const q = financeApi.usePayoutsQuery(
    { scope: staff.scope, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  function page(cursor?: string) {
    const p = new URLSearchParams(params);
    if (cursor) p.set('after', cursor);
    else p.delete('after');
    return `${staff.base}${p.size ? `?${p}` : ''}`;
  }
  return (
    <FinancePage title="Finance" base={staff.base}>
      {!valid ? (
        <Invalid />
      ) : q.isError ? (
        <ErrorCard
          error={q.error}
          busy={q.isFetching}
          retry={() => void q.refetch()}
        />
      ) : !q.currentData ? (
        <p role="status">Loading payouts…</p>
      ) : (
        <section className="finance-card">
          <h2>Payout requests</h2>
          <p>
            At most 50 records, ordered by ID. Status filtering covers this page
            only; no global payout total or trend is inferred.
          </p>
          <div className="finance-toolbar finance-fields">
            <label>
              Status on this page
              <select
                value={status}
                onChange={(e) => {
                  const p = new URLSearchParams(params);
                  if (e.target.value === 'all') p.delete('status');
                  else p.set('status', e.target.value);
                  setParams(p);
                }}
              >
                <option value="all">All statuses</option>
                {[
                  'requested',
                  'approved',
                  'submitting',
                  'pending',
                  'succeeded',
                  'review',
                  'rejected',
                  'failed',
                  'abandoned',
                  'blocked',
                  'reversed',
                ].map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            <Button disabled={q.isFetching} onClick={() => void q.refetch()}>
              Refresh payouts
            </Button>
          </div>
          <ul className="finance-list">
            {q.currentData.items
              .filter((p) => status === 'all' || p.status === status)
              .map((p) => (
                <li key={p.id}>
                  <h3>
                    <Link
                      to={`${staff.base}/payouts/${p.id}${params.size ? `?${params}` : ''}`}
                    >
                      {p.reference}
                    </Link>
                  </h3>
                  <p>{providerLabels[p.provider]}</p>
                  <p>
                    Seller {p.sellerId} · {label(p.status)} ·{' '}
                    {formatMoney(p.amountMinor)}
                  </p>
                  <Accounting payout={p} />
                </li>
              ))}
          </ul>
          {!q.currentData.items.some(
            (p) => status === 'all' || p.status === status,
          ) && <p>No matching payouts on this page.</p>}
          <nav className="finance-toolbar" aria-label="Payout pages">
            {after && <Link to={page()}>First payout page</Link>}
            {q.currentData.nextCursor && (
              <Link to={page(q.currentData.nextCursor)}>Next payout page</Link>
            )}
          </nav>
        </section>
      )}
    </FinancePage>
  );
}
function Accounting({ payout: p }: { payout: Payout }) {
  return (
    <>
      <p>
        {p.submitted
          ? 'Transfer submission recorded'
          : 'Not submitted for transfer'}
      </p>
      <p>
        {p.settled ? 'Paid accounting recorded' : 'No paid accounting recorded'}
      </p>
      <p>
        {p.restored
          ? 'Accounting restored; current eligibility must still be checked'
          : 'No accounting restoration recorded'}
      </p>
      {p.reviewReason && <p>Review reason: {label(p.reviewReason)}</p>}
      <p>
        Pending/review flags do not prove success or release funds. Provider
        fees and liquidity are not inferred.
      </p>
    </>
  );
}
export function StaffPayoutPage() {
  const staff = useStaff(),
    { payoutId } = useParams();
  return staff && payoutId ? (
    <PayoutDetail
      key={`${staff.scope}-${payoutId}`}
      staff={staff}
      id={payoutId}
    />
  ) : null;
}
function PayoutDetail({ staff, id }: { staff: Staff; id: string }) {
  const [params] = useSearchParams(),
    valid =
      z.uuid().safeParse(id).success &&
      (params.get('after') === null ||
        z.uuid().safeParse(params.get('after')).success);
  const q = financeApi.usePayoutQuery(
    { scope: staff.scope, id },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const d = q.currentData;
  const action = useFinanceAction(
    staff.scope,
    d ? signature([payoutReceipt(d)]) : '',
    async (expected, remember) => {
      const fresh = await q.refetch().unwrap();
      const records = [payoutReceipt(fresh)];
      remember(assertReadback(expected, records));
      return signature(records);
    },
  );
  return (
    <FinancePage title="Payout details" base={staff.base}>
      <Link to={`${staff.base}${params.size ? `?${params}` : ''}`}>
        Back to payout page
      </Link>
      {!valid ? (
        <Invalid />
      ) : q.isError ? (
        <ErrorCard
          error={q.error}
          busy={q.isFetching}
          retry={() => void action.recover()}
        />
      ) : !d ? (
        <p role="status">Loading payout…</p>
      ) : (
        <>
          {action.panel}
          <section className="finance-card">
            <h2>{d.reference}</h2>
            <p>{providerLabels[d.provider]}</p>
            <p>
              Seller {d.sellerId} · Bank {d.bankId} · Version {d.version}
            </p>
            <p>
              Status: {label(d.status)} · {formatMoney(d.amountMinor)}
            </p>
            <Accounting payout={d} />
            <p>
              The requester ID is not projected. The backend enforces a
              different finance approver, including after role changes.
            </p>
            {!action.confirming &&
              staff.role === 'finance' &&
              !d.submitted &&
              ['requested', 'approved', 'review'].includes(d.status) && (
                <FinancialForm
                  key={`${d.version}-${action.epoch}`}
                  title="Payout decision"
                  fields={[
                    {
                      name: 'decision',
                      label: 'Decision',
                      options: ['approved', 'rejected'],
                    },
                  ]}
                  blocked={action.blocked || q.isFetching}
                  prepare={action.prepare}
                  build={(v) => ({
                    kind: 'payout',
                    id: d.id,
                    sellerId: d.sellerId,
                    reference: d.reference,
                    body: decision.parse({
                      decision: v.decision,
                      expectedVersion: d.version,
                    }),
                  })}
                />
              )}
            <Button
              disabled={action.blocked || q.isFetching || action.confirming}
              onClick={() =>
                action.prepare({
                  kind: 'reconcile',
                  id: d.id,
                  sellerId: d.sellerId,
                  reference: d.reference,
                  version: d.version,
                  body: {},
                })
              }
            >
              Review original-reference reconciliation
            </Button>
            <h3>Payout events</h3>
            <p>
              Up to 100 events in server order. Timestamps and actor IDs are not
              projected.
            </p>
            <ol>
              {d.events.map((e, i) => (
                <li key={i}>{label(e.event)}</li>
              ))}
            </ol>
          </section>
        </>
      )}
    </FinancePage>
  );
}
export function StaffBanksPage() {
  const staff = useStaff();
  return staff ? <Banks key={staff.scope} staff={staff} /> : null;
}
function Banks({ staff }: { staff: Staff }) {
  const q = financeApi.useBanksQuery(staff.scope, {
      refetchOnMountOrArgChange: true,
    }),
    d = q.currentData;
  const revision = d ? signature(d.items.map(bankReceipt)) : '';
  const action = useFinanceAction(
    staff.scope,
    revision,
    async (expected, remember) => {
      const fresh = await q.refetch().unwrap();
      const rows = fresh.items.map(bankReceipt);
      remember(assertReadback(expected, rows));
      return signature(rows);
    },
  );
  return (
    <FinancePage title="Bank review" base={staff.base}>
      {q.isError ? (
        <ErrorCard
          error={q.error}
          busy={q.isFetching}
          retry={() => void action.recover()}
        />
      ) : !d ? (
        <p role="status">Loading masked bank submissions…</p>
      ) : (
        <>
          {action.panel}
          <section className="finance-card">
            <h2>Current beneficiary submissions</h2>
            <p>
              At most 50 current submissions ordered by creation. No
              bank-directory or pagination contract exists. Full account numbers
              and recipient codes are never exposed. Matching verifies a
              beneficiary, not identity.
            </p>
            {!d.items.length && <p>No bank submissions returned.</p>}
            <ul className="finance-list">
              {d.items.map((b) => (
                <li key={b.id}>
                  <h3>Seller {b.sellerId}</h3>
                  <p>{providerLabels[b.provider]}</p>
                  <p>
                    Bank {b.bankCode} · Account ending {b.lastFour} ·{' '}
                    {label(b.status)} · Version {b.version}
                  </p>
                  <p>Submitted name: {b.accountName}</p>
                  <p>
                    Resolved name: {b.resolvedName ?? 'Not resolved'} ·{' '}
                    {b.nameMatches
                      ? 'Names match'
                      : 'Names do not match / verification incomplete'}
                  </p>
                  {!action.confirming &&
                    staff.role === 'finance' &&
                    b.current &&
                    ['verified', 'pending', 'review'].includes(b.status) && (
                      <>
                        <FinancialForm
                          key={`${b.id}-${b.version}-${action.epoch}`}
                          title={`Bank decision ${b.lastFour}`}
                          fields={[
                            {
                              name: 'decision',
                              label: 'Decision',
                              options:
                                b.status === 'verified' && b.nameMatches
                                  ? ['approved', 'rejected']
                                  : ['rejected'],
                            },
                          ]}
                          blocked={action.blocked || q.isFetching}
                          prepare={action.prepare}
                          build={(v) => ({
                            kind: 'bank',
                            id: b.id,
                            sellerId: b.sellerId,
                            body: decision.parse({
                              decision: v.decision,
                              expectedVersion: b.version,
                            }),
                          })}
                        />
                        {['pending', 'review'].includes(b.status) && (
                          <Button
                            disabled={action.blocked || q.isFetching}
                            onClick={() =>
                              action.prepare({
                                kind: 'resolve',
                                id: b.id,
                                body: {},
                              })
                            }
                          >
                            Review beneficiary resolution {b.lastFour}
                          </Button>
                        )}
                      </>
                    )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </FinancePage>
  );
}
export function StaffCommissionPage() {
  const staff = useStaff();
  return staff ? <Commission key={staff.scope} staff={staff} /> : null;
}
function Commission({ staff }: { staff: Staff }) {
  const q = financeApi.useCommissionQuery(staff.scope, {
      refetchOnMountOrArgChange: true,
    }),
    d = q.currentData;
  const records = d
    ? [
        {
          record: 'commission' as const,
          version: d.version,
          sellerBps: d.sellerBps,
        },
      ]
    : [];
  const action = useFinanceAction(
    staff.scope,
    signature(records),
    async (expected, remember) => {
      const fresh = await q.refetch().unwrap();
      const records = [
        {
          record: 'commission' as const,
          version: fresh.version,
          sellerBps: fresh.sellerBps,
        },
      ];
      remember(assertReadback(expected, records));
      return signature(records);
    },
  );
  return (
    <FinancePage title="Commission" base={staff.base}>
      {q.isError ? (
        <ErrorCard
          error={q.error}
          busy={q.isFetching}
          retry={() => void action.recover()}
        />
      ) : !d ? (
        <p role="status">Loading commission…</p>
      ) : (
        <>
          {action.panel}
          <section className="finance-card">
            <h2>Future-order commission rule</h2>
            <p>
              Version {d.version} · Seller {d.sellerBps} basis points (
              {(d.sellerBps / 100).toFixed(2)}%) · Company 0%
            </p>
            <p>
              Basis: items excluding delivery, half-up per portion. A change
              creates a future-order version; existing purchases, captures,
              receipts and refunds remain unchanged.
            </p>
            {staff.role === 'administrator' && !action.confirming && (
              <FinancialForm
                key={`${d.version}-${action.epoch}`}
                title="Commission change"
                fields={[
                  {
                    name: 'bps',
                    label: 'Seller commission (basis points, 0–10000)',
                    initial: String(d.sellerBps),
                    type: 'number',
                  },
                ]}
                blocked={action.blocked || q.isFetching}
                prepare={action.prepare}
                build={(v) => ({
                  kind: 'commission',
                  body: commissionInput.parse({
                    sellerBps: Number(
                      z
                        .string()
                        .regex(/^[0-9]+$/)
                        .parse(v.bps),
                    ),
                    expectedVersion: d.version,
                  }),
                })}
              />
            )}
          </section>
        </>
      )}
    </FinancePage>
  );
}
export function StaffCreatePayoutPage() {
  const staff = useStaff();
  return staff?.role === 'administrator' ? (
    <CreatePayout staff={staff} />
  ) : null;
}
function CreatePayout({ staff }: { staff: Staff }) {
  const navigate = useNavigate(),
    [params] = useSearchParams(),
    [load] = financeApi.useLazyPayoutQuery();
  const action = useFinanceAction(staff.scope, '', async (receipts) => {
    const receipt = receipts.at(-1);
    if (receipt?.record === 'payout' && receipt.id) {
      const fresh = await load({ scope: staff.scope, id: receipt.id }).unwrap();
      assertReadback(receipts, [payoutReceipt(fresh)]);
      navigate(`${staff.base}/payouts/${fresh.id}`, { replace: true });
    }
    return '';
  });
  return (
    <FinancePage title="Request payout" base={staff.base}>
      {action.panel}
      <section className="finance-card">
        <h2>Reserve eligible seller earnings</h2>
        <p>
          NGN 1,000–500,000, no more than current available earnings. An
          approved current beneficiary is required. Seven elapsed days after
          delivery/collection and unresolved return holds are checked by the
          server. A different finance user must approve before transfer
          submission.
        </p>
        {!action.confirming && (
          <FinancialForm
            key={action.epoch}
            title="Payout request"
            fields={[
              {
                name: 'sellerId',
                label: 'Seller ID',
                initial: params.get('sellerId') ?? '',
              },
              { name: 'amount', label: 'Amount (NGN)' },
              {
                name: 'sources',
                label: 'Optional portion IDs (comma or whitespace separated)',
              },
            ]}
            blocked={action.blocked}
            prepare={action.prepare}
            build={(v) => {
              const amount = toMinor(moneyInput.parse(v.amount));
              const sources = (v.sources ?? '')
                .trim()
                .split(/[ ,\t\r\n]+/)
                .filter(Boolean);
              return {
                kind: 'create',
                key: crypto.randomUUID(),
                body: payoutCreate.parse({
                  sellerId: v.sellerId,
                  amountMinor: amount,
                  ...(sources.length ? { suborderIds: sources } : {}),
                }),
              };
            }}
          />
        )}
      </section>
    </FinancePage>
  );
}
export function StaffEarningsPage() {
  const staff = useStaff(),
    { sellerId } = useParams();
  return staff ? (
    <Earnings
      key={`${staff.scope}-${sellerId ?? ''}`}
      staff={staff}
      id={sellerId}
    />
  ) : null;
}
function Earnings({ staff, id }: { staff: Staff; id?: string }) {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    after = params.get('after') ?? undefined;
  const valid =
    !!id &&
    z.uuid().safeParse(id).success &&
    (after === undefined || z.uuid().safeParse(after).success);
  const q = financeApi.useStatementQuery(
      { scope: staff.scope, id: id ?? '', after },
      { skip: !valid, refetchOnMountOrArgChange: true },
    ),
    d = q.currentData;
  const recordList = d
    ? d.recoveries.map((r) => ({
        record: 'recovery' as const,
        id: r.id,
        sellerId: d.sellerId,
        version: r.version,
        approvedMinor: r.approvedMinor,
      }))
    : [];
  const revision = d
    ? JSON.stringify([
        d.availableMinor,
        d.reservedMinor,
        d.ledgerBalanceMinor,
        recordList,
        d.entries.map((e) => e.id),
      ])
    : '';
  const action = useFinanceAction(
    staff.scope,
    revision,
    async (expected, remember) => {
      const fresh = await q.refetch().unwrap();
      const records = fresh.recoveries.map((r) => ({
        record: 'recovery' as const,
        id: r.id,
        sellerId: fresh.sellerId,
        version: r.version,
        approvedMinor: r.approvedMinor,
      }));
      remember(assertReadback(expected, records));
      return JSON.stringify([
        fresh.availableMinor,
        fresh.reservedMinor,
        fresh.ledgerBalanceMinor,
        records,
        fresh.entries.map((e) => e.id),
      ]);
    },
  );
  return (
    <FinancePage title="Seller earnings" base={staff.base}>
      {!id ? (
        <section className="finance-card">
          <h2>Look up seller statement</h2>
          <Lookup
            onOpen={(value) => navigate(`${staff.base}/earnings/${value}`)}
          />
        </section>
      ) : !valid ? (
        <Invalid />
      ) : q.isError ? (
        <ErrorCard
          error={q.error}
          busy={q.isFetching}
          retry={() => void action.recover()}
        />
      ) : !d ? (
        <p role="status">Loading seller statement…</p>
      ) : (
        <>
          {action.panel}
          <section className="finance-card">
            <h2>Seller {d.sellerId}</h2>
            <p>{providerLabels[d.provider]}</p>
            <dl className="finance-values">
              {[
                ['Available earnings', d.availableMinor],
                ['On hold', d.heldMinor],
                ['Reserved', d.reservedMinor],
                ['Paid allocations', d.paidMinor],
                ['Gross items', d.grossMinor],
                ['Commission', d.commissionMinor],
                ['Delivery (excluded)', d.deliveryMinor],
                ['Refunded net', d.refundedNetMinor],
                ['Seller fees', d.sellerFeesMinor],
                ['Outstanding recovery', d.outstandingRecoveryMinor],
                ['Ledger balance', d.ledgerBalanceMinor],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{formatMoney(value!)}</dd>
                </div>
              ))}
            </dl>
            <p>
              Balances include all applicable sources independently of this
              entry page. Ledger balance is not available payout money. Provider
              costs/liquidity are separate; no estimated fees are deducted.
            </p>
            {staff.role === 'administrator' && (
              <Link to={`${staff.base}/payouts/new?sellerId=${d.sellerId}`}>
                Request seller payout
              </Link>
            )}
          </section>
          <section className="finance-card">
            <h2>Source positions</h2>
            <ul className="finance-list">
              {d.portions.map((p) => (
                <li key={p.id}>
                  <strong>Portion {p.id}</strong>
                  <p>
                    Order {p.orderId} ·{' '}
                    {p.eligible ? 'Eligible' : 'Held / not eligible'}
                  </p>
                  <p>
                    Available {formatMoney(p.available)} · Held{' '}
                    {formatMoney(p.held)} · Reserved {formatMoney(p.reserved)} ·
                    Paid {formatMoney(p.paid)} · Refunded{' '}
                    {formatMoney(p.refunded)} · Offset {formatMoney(p.offset)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <section className="finance-card">
            <h2>Recovery approvals</h2>
            <p>
              Recovery targets and applied offsets are source-linked. Approval
              offsets future eligible earnings, never a direct bank debit or
              held/reserved funds.
            </p>
            {!d.recoveries.length && <p>No recoveries recorded.</p>}
            {d.recoveries.map((r) => (
              <section key={r.id}>
                <h3>Recovery {r.id}</h3>
                <p>
                  Target {formatMoney(r.targetMinor)} · Approved{' '}
                  {formatMoney(r.approvedMinor)} · Applied{' '}
                  {formatMoney(r.appliedMinor)} · Version {r.version}
                </p>
                {staff.role === 'finance' && !action.confirming && (
                  <FinancialForm
                    key={`${r.id}-${r.version}-${action.epoch}`}
                    title={`Recovery decision ${r.id}`}
                    fields={[
                      {
                        name: 'decision',
                        label: 'Decision',
                        options: r.appliedMinor
                          ? ['approved']
                          : ['approved', 'rejected'],
                      },
                      {
                        name: 'amount',
                        label: 'Approval amount (NGN)',
                        initial: `${BigInt(r.targetMinor) / 100n}.${(BigInt(r.targetMinor) % 100n).toString().padStart(2, '0')}`,
                      },
                    ]}
                    blocked={action.blocked || q.isFetching}
                    prepare={action.prepare}
                    build={(v) => {
                      const amount = toMinor(moneyInput.parse(v.amount));
                      if (
                        v.decision === 'approved' &&
                        (amount > r.targetMinor || amount < r.appliedMinor)
                      )
                        throw new Error(
                          'Amount must stay between applied offsets and the current target.',
                        );
                      return {
                        kind: 'recovery',
                        id: r.id,
                        sellerId: d.sellerId,
                        body: recoveryInput.parse({
                          decision: v.decision,
                          expectedVersion: r.version,
                          amountMinor: v.decision === 'rejected' ? 0 : amount,
                        }),
                      };
                    }}
                  />
                )}
              </section>
            ))}
          </section>
          <section className="finance-card">
            <h2>Earnings ledger</h2>
            <p>
              UUID order, not chronology. Signed movements do not replace global
              balances.
            </p>
            <ul className="finance-list">
              {d.entries.map((e) => (
                <li key={e.id}>
                  <strong>{label(e.kind)}</strong>
                  <p>{e.source}</p>
                  <p>
                    Seller {formatMoney(e.sellerDeltaMinor)} · Gross{' '}
                    {formatMoney(e.grossMinor)} · Commission{' '}
                    {formatMoney(e.commissionMinor)} · Delivery{' '}
                    {formatMoney(e.deliveryMinor)} · Recovery{' '}
                    {formatMoney(e.recoveryDeltaMinor)}
                  </p>
                </li>
              ))}
            </ul>
            {!d.entries.length && <p>No ledger entries on this page.</p>}
            <nav className="finance-toolbar" aria-label="Earnings entry pages">
              {after && (
                <Link to={`${staff.base}/earnings/${id}`}>
                  First earnings page
                </Link>
              )}
              {d.nextCursor && (
                <Link to={`${staff.base}/earnings/${id}?after=${d.nextCursor}`}>
                  Next earnings page
                </Link>
              )}
            </nav>
          </section>
        </>
      )}
    </FinancePage>
  );
}
const lookupSchema = z.object({ id: z.uuid('Enter a valid seller ID.') });
function Lookup({ onOpen }: { onOpen: (id: string) => void }) {
  const form = useForm<z.infer<typeof lookupSchema>>({
    resolver: zodResolver(lookupSchema),
    defaultValues: { id: '' },
  });
  return (
    <form noValidate onSubmit={form.handleSubmit((v) => onOpen(v.id))}>
      <div className="finance-fields">
        <label>
          Seller ID
          <input {...form.register('id')} />
        </label>
        {form.formState.errors.id && (
          <p role="alert">{form.formState.errors.id.message}</p>
        )}
        <Button type="submit">Open seller statement</Button>
      </div>
    </form>
  );
}
