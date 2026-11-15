import { useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { operationsApi, operationError, uncertain } from './api';
import {
  coherent,
  label,
  ngn,
  nextStatuses,
  revision,
  returnStatuses,
} from './contracts';
import type { Order, Progress, Operation } from './contracts';
import { Badge, OperationNavigation, ReadError, RequestSummary } from './ui';
import { useOperationsScope } from './owner';
import {
  UnpaidForm,
  PortionForm,
  RequestForm,
  ReviewForm,
  InspectionForm,
} from './forms';
import './admin-operations.css';
export type View = 'orders' | 'delivery' | 'ready-for-pickup' | 'cancelled';
const titles: Record<View, string> = {
  orders: 'Orders',
  delivery: 'Delivery',
  'ready-for-pickup': 'Ready for pickup',
  cancelled: 'Cancelled orders',
};
const lookup = z.object({ id: z.uuid('Enter a valid order ID.') });
type RecordVersion = { version: number; status: string };
function recordVersions(
  order: Order,
  progress: Progress,
): Record<string, RecordVersion> {
  const values: Record<string, RecordVersion> = {
    [`order:${order.id}`]: { version: order.version, status: order.status },
  };
  for (const p of progress.portions)
    values[`portion:${p.suborderId}`] = {
      version: p.version,
      status: p.status,
    };
  for (const r of progress.requests)
    values[`request:${r.id}`] = { version: r.version, status: r.status };
  return values;
}
function meetsFloor(
  order: Order,
  progress: Progress,
  floors: Record<string, RecordVersion>,
) {
  const current = recordVersions(order, progress);
  return Object.entries(floors).every(([id, floor]) => {
    const value = current[id];
    return (
      value !== undefined &&
      (value.version > floor.version ||
        (value.version === floor.version && value.status === floor.status))
    );
  });
}
export function AdminOrdersPage({
  view = 'orders',
  returnDetail = false,
}: {
  view?: View;
  returnDetail?: boolean;
}) {
  const scope = useOperationsScope(),
    params = useParams(),
    [search] = useSearchParams(),
    navigate = useNavigate();
  const id = returnDetail ? search.get('orderId') : params.orderId;
  const requestId = returnDetail ? params.requestId : undefined;
  const valid =
    (id === undefined || id === null || z.uuid().safeParse(id).success) &&
    (!returnDetail ||
      (!!requestId && z.uuid().safeParse(requestId).success && !!id)) &&
    (search.get('after') === null ||
      z.uuid().safeParse(search.get('after')).success) &&
    (search.get('status') === null ||
      search.get('status') === 'all' ||
      z.enum(returnStatuses).safeParse(search.get('status')).success);
  const backParams = new URLSearchParams(search);
  backParams.delete('orderId');
  const form = useForm<z.infer<typeof lookup>>({
    resolver: zodResolver(lookup),
    defaultValues: { id: '' },
  });
  return (
    <div className="page admin-operations">
      <PageHeader
        title={returnDetail ? 'Return request' : titles[view]}
        description="Company-managed order operations and recorded returns."
        breadcrumbs={[
          { label: 'Admin dashboard', to: '/admin' },
          { label: returnDetail ? 'Return request' : titles[view] },
        ]}
      />
      <OperationNavigation id={valid && id ? id : undefined} />
      {!valid ? (
        <section role="alert" className="operation-card">
          <p>This operation link is invalid.</p>
          <Link to="/admin/orders">Look up an order</Link>
        </section>
      ) : !id ? (
        <section className="operation-card">
          <h2>Look up an order</h2>
          <p>
            A marketplace-wide order or delivery queue is unavailable. Enter a
            known order ID to inspect current records. Cancelled and
            ready-for-pickup views cover only that order.
          </p>
          <form
            className="operation-lookup"
            noValidate
            onSubmit={form.handleSubmit(
              (v) => void navigate(`/admin/${view}/${v.id}`),
            )}
          >
            <label>
              Order ID
              <input
                {...form.register('id')}
                aria-invalid={!!form.formState.errors.id}
              />
            </label>
            {form.formState.errors.id && (
              <p role="alert">{form.formState.errors.id.message}</p>
            )}
            <Button type="submit">Open order</Button>
          </form>
        </section>
      ) : (
        scope && (
          <OrderWorkspace
            key={`${scope}-${id}-${requestId ?? view}`}
            scope={scope}
            id={id}
            view={view}
            requestId={requestId}
            returnBack={`/admin/returns${backParams.size ? `?${backParams.toString()}` : ''}`}
          />
        )
      )}
    </div>
  );
}
function OrderWorkspace({
  scope,
  id,
  view,
  requestId,
  returnBack,
}: {
  scope: string;
  id: string;
  view: View;
  requestId?: string;
  returnBack: string;
}) {
  const order = operationsApi.useAdminOrderQuery(
    { scope, id },
    { refetchOnMountOrArgChange: true },
  );
  const progress = operationsApi.useAdminProgressQuery(
    { scope, id },
    { refetchOnMountOrArgChange: true },
  );
  const fetching = order.isFetching || progress.isFetching;
  const refresh = async () => {
    const [o, p] = await Promise.all([
      order.refetch().unwrap(),
      progress.refetch().unwrap(),
    ]);
    if (!coherent(o, p)) throw new Error('Order readback mismatch.');
    return { order: o, progress: p };
  };
  if (order.isError || progress.isError)
    return (
      <ReadError
        error={order.isError ? order.error : progress.error}
        busy={fetching}
        retry={() => void refresh().catch(() => undefined)}
      />
    );
  if (!order.currentData || !progress.currentData)
    return <p role="status">Loading order and progress…</p>;
  return (
    <CurrentOrder
      order={order.currentData}
      progress={progress.currentData}
      fetching={fetching}
      refresh={refresh}
      scope={scope}
      view={view}
      requestId={requestId}
      returnBack={returnBack}
    />
  );
}
function CurrentOrder({
  order,
  progress,
  fetching,
  refresh,
  scope,
  view,
  requestId,
  returnBack,
}: {
  order: Order;
  progress: Progress;
  fetching: boolean;
  refresh: () => Promise<{ order: Order; progress: Progress }>;
  scope: string;
  view: View;
  requestId?: string;
  returnBack: string;
}) {
  const [operate] = operationsApi.useAdminOperateMutation();
  const [prepared, setPrepared] = useState<Operation>(),
    [retry, setRetry] = useState<Operation>(),
    [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [barrier, setBarrier] = useState<string>(),
    [epoch, setEpoch] = useState(0),
    [floors, setFloors] = useState<Record<string, RecordVersion>>({});
  const matches = coherent(order, progress),
    behind = barrier !== undefined && revision(order, progress) !== barrier;
  const selected = requestId
    ? progress.requests.find((r) => r.id === requestId)
    : undefined;
  const blocked =
    busy ||
    fetching ||
    locked ||
    !meetsFloor(order, progress, floors) ||
    !matches ||
    behind ||
    (!!requestId && !selected);
  function prepare(operation: Operation) {
    if (blocked) return;
    setMessage('');
    setPrepared(operation);
  }
  async function reload() {
    setBusy(true);
    setPrepared(undefined);
    setMessage('');
    setEpoch((v) => v + 1);
    try {
      const fresh = await refresh();
      if (!meetsFloor(fresh.order, fresh.progress, floors))
        throw new Error('Readback is older than an acknowledged outcome.');
      setFloors({ ...floors, ...recordVersions(fresh.order, fresh.progress) });
      setBarrier(revision(fresh.order, fresh.progress));
      setLocked(false);
      setRetry(undefined);
      setMessage(
        'Current order and progress loaded. Review the records before a new operation.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(operationError(error));
    } finally {
      setBusy(false);
    }
  }
  async function perform(operation: Operation) {
    setBusy(true);
    setPrepared(undefined);
    setMessage('');
    setRetry(undefined);
    try {
      const receipt = await operate({ scope, operation }).unwrap();
      const receiptId = 'id' in receipt ? receipt.id : receipt.suborderId;
      const receiptKind =
        operation.kind === 'order'
          ? 'order'
          : operation.kind === 'portion'
            ? 'portion'
            : 'request';
      const nextFloors = {
        ...floors,
        [`${receiptKind}:${receiptId}`]: {
          version: receipt.version,
          status: receipt.status,
        },
      };
      setFloors(nextFloors);
      setLocked(true);
      const fresh = await refresh();
      const current =
        operation.kind === 'order'
          ? fresh.order
          : operation.kind === 'portion'
            ? fresh.progress.portions.find((p) => p.suborderId === operation.id)
            : fresh.progress.requests.find(
                (r) => r.id === ('id' in receipt ? receipt.id : ''),
              );
      if (
        current === undefined ||
        !meetsFloor(fresh.order, fresh.progress, nextFloors) ||
        current.version < receipt.version ||
        (current.version === receipt.version &&
          current.status !== receipt.status) ||
        ('orderId' in receipt && receipt.orderId !== order.id)
      )
        throw new Error('Outcome readback was not confirmed.');
      setBarrier(revision(fresh.order, fresh.progress));
      setFloors({
        ...nextFloors,
        ...recordVersions(fresh.order, fresh.progress),
      });
      setLocked(false);
      setEpoch((v) => v + 1);
      setMessage(
        `Operation recorded (${label(receipt.status)}). Current order and progress refreshed.`,
      );
    } catch (error) {
      setLocked(true);
      setMessage(operationError(error));
      if (operation.kind === 'create' && uncertain(error)) setRetry(operation);
    } finally {
      setBusy(false);
    }
  }
  const portions = progress.portions.filter((p) =>
    view === 'ready-for-pickup'
      ? p.status === 'ready_for_pickup'
      : view === 'cancelled'
        ? p.status === 'cancelled'
        : true,
  );
  const address = order.fulfilment.address;
  return (
    <>
      {requestId && <Link to={returnBack}>Back to returns queue</Link>}
      <div className="operation-toolbar">
        <Button
          variant="secondary"
          disabled={busy || fetching}
          onClick={() => void reload()}
        >
          Refresh order and progress
        </Button>
        <span>Order version {order.version}</span>
      </div>
      {(busy || fetching) && <p role="status">Updating order and progress…</p>}
      {!matches && !fetching && (
        <p role="alert">
          Order and progress do not match. Refresh both before an operation.
        </p>
      )}
      {behind && !busy && !fetching && !locked && (
        <p role="alert">
          A newer record is available. Refresh and review before an operation.
        </p>
      )}
      {message && !busy && !fetching && (
        <section className="operation-card" role={locked ? 'alert' : 'status'}>
          <p>{message}</p>
          {locked && (
            <>
              <p>
                Further operations are locked. Refresh order and progress, then
                review the outcome before making another change.
              </p>
              {retry && (
                <>
                  <p>
                    Only request creation supports an exact same-key replay.
                    This retries the saved request, without changing products,
                    quantities or exception reason. Navigating away loses this
                    saved replay.
                  </p>
                  <Button
                    onClick={() => void perform(retry)}
                    disabled={busy || fetching}
                  >
                    Retry same request
                  </Button>
                </>
              )}
            </>
          )}
        </section>
      )}
      {prepared && (
        <section
          className="operation-card operation-confirm"
          role="group"
          aria-label="Confirm operational change"
        >
          <h2>
            Confirm{' '}
            {prepared.kind === 'create'
              ? 'request creation'
              : prepared.kind === 'inspect'
                ? 'physical inspection'
                : prepared.kind === 'review'
                  ? 'return decision'
                  : prepared.kind === 'order'
                    ? 'unpaid order change'
                    : 'fulfilment change'}
          </h2>
          <p>Order {order.id}</p>
          <p>Target {prepared.id}</p>
          <OperationPreview operation={prepared} order={order} />
          <p>
            {prepared.kind === 'inspect'
              ? 'Confirm the goods were physically received. Resellable inspection restores stock once; inspection queues an approved refund. Missing goods cannot be received or refunded.'
              : prepared.kind === 'review'
                ? 'Approval can allocate a refund. Approved cancellations restore unshipped stock and queue a refund; approved returns still require physical inspection. Rejection releases the requested quantity claim.'
                : prepared.kind === 'order'
                  ? 'This ends the unpaid order and releases its stock hold. An order that expired meanwhile stays expired. Paid orders must use reviewed portion requests.'
                  : prepared.kind === 'portion'
                    ? 'Record only a milestone confirmed by company operations. Delivery/collection completion starts the return-policy clock. Payment and immutable purchase values remain separate.'
                    : 'Check each product and quantity against operational records. Failed-delivery returns block further progress and require receipt inspection. An exception does not prove hygiene or physical receipt.'}
          </p>
          <div className="operation-toolbar">
            <Button
              disabled={blocked}
              onClick={() => {
                if (!blocked) void perform(prepared);
              }}
            >
              Confirm operation
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setPrepared(undefined);
                setEpoch((v) => v + 1);
              }}
            >
              Cancel operation
            </Button>
          </div>
        </section>
      )}
      {requestId && !selected ? (
        <section className="operation-card" role="alert">
          This return request does not belong to the selected order or is
          unavailable.
        </section>
      ) : (
        <>
          <div className="operation-grid">
            <section className="operation-card">
              <h2>Order snapshot</h2>
              <p>Order {order.id}</p>
              <p>
                Payment: <Badge value={order.status} />
              </p>
              <p>
                Fulfilment: <Badge value={progress.status} />
              </p>
              <dl className="operation-details">
                <div>
                  <dt>Purchased items</dt>
                  <dd>{ngn(order.itemsSubtotalMinor)}</dd>
                </div>
                <div>
                  <dt>Outbound delivery</dt>
                  <dd>{ngn(order.deliveryFeeMinor)}</dd>
                </div>
                <div>
                  <dt>Original total (NGN)</dt>
                  <dd>{ngn(order.totalMinor)}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>
                    <Timestamp value={order.createdAt} />
                  </dd>
                </div>
                <div>
                  <dt>Unpaid hold expiry</dt>
                  <dd>
                    <Timestamp value={order.expiresAt} />
                  </dd>
                </div>
              </dl>
              <p>
                Original purchase values stay unchanged by returns. No
                cash-on-delivery or provider refund control is available here.
              </p>
            </section>
            <section className="operation-card">
              <h2>
                {order.fulfilment.kind === 'pickup'
                  ? 'Pickup location'
                  : 'Delivery details'}
              </h2>
              <p>
                {order.fulfilment.name} · {order.fulfilment.city}
              </p>
              <p>{order.fulfilment.estimate}</p>
              {typeof address === 'string' ? (
                <p>{address}</p>
              ) : address ? (
                <address>
                  {address.recipient}
                  <br />
                  {address.phone}
                  <br />
                  {address.line1}
                  <br />
                  {address.line2 && (
                    <>
                      {address.line2}
                      <br />
                    </>
                  )}
                  {address.city}, {address.state}, {address.country}
                </address>
              ) : (
                <p>No address supplied in the snapshot.</p>
              )}
              <p>
                Estimates are company guidance. Courier assignment and live
                tracking are unavailable.
              </p>
            </section>
          </div>
          {!requestId && order.status === 'pending_payment' && !prepared && (
            <section className="operation-card">
              <h2>Unpaid order</h2>
              <UnpaidForm
                key={`${revision(order, progress)}-${epoch}`}
                order={order}
                blocked={blocked || order.version >= 4294967295}
                prepare={prepare}
              />
            </section>
          )}
          {order.status !== 'paid' && (
            <section className="operation-card">
              <h2>Original purchased items</h2>
              <p>
                These are purchase snapshots, not active fulfilment portions or
                reserved stock totals.
              </p>
              <ul className="operation-list">
                {order.suborders.flatMap((portion) =>
                  portion.items.map((item) => (
                    <li key={`${portion.id}-${item.productId}`}>
                      <strong>{item.name}</strong>
                      <p>
                        {item.quantity} × {ngn(item.unitPriceMinor)} ={' '}
                        {ngn(item.lineTotalMinor)}
                      </p>
                      <p>
                        Portion {portion.id} · Product {item.productId}
                      </p>
                    </li>
                  )),
                )}
              </ul>
            </section>
          )}
          {!requestId && (
            <section aria-label="Selected order portions">
              <h2>
                {view === 'ready-for-pickup'
                  ? 'Ready-for-pickup portions'
                  : view === 'cancelled'
                    ? 'Cancelled portions'
                    : 'Order portions'}
              </h2>
              <p>
                This view covers only order {order.id}. No global queue or total
                is implied.
              </p>
              {portions.length === 0 && (
                <p>
                  No matching fulfilment portions for this order.
                  {order.status !== 'paid'
                    ? ' Fulfilment begins only after verified payment.'
                    : ''}
                </p>
              )}
              {portions.map((p) => {
                const snapshot = order.suborders.find(
                  (s) => s.id === p.suborderId,
                );
                if (!snapshot) return null;
                const cancellation = progress.requests.some(
                  (r) =>
                    r.suborderId === p.suborderId &&
                    ((r.kind === 'cancellation' && r.status === 'requested') ||
                      (r.reason === 'failed_delivery' &&
                        r.status !== 'rejected')),
                );
                return (
                  <section className="operation-card" key={p.suborderId}>
                    <h3>Portion {p.suborderId}</h3>
                    <p>
                      {snapshot.sellerId
                        ? `Seller ${snapshot.sellerId}`
                        : 'Company-owned items'}
                    </p>
                    <p>
                      <Badge value={p.status} /> · Version {p.version}
                    </p>
                    <p>Current estimate: {p.estimate ?? 'Not supplied'}</p>
                    {p.completedAt && (
                      <p>
                        Completed: <Timestamp value={p.completedAt} />
                      </p>
                    )}
                    <ul className="operation-list">
                      {snapshot.items.map((item) => (
                        <li key={item.productId}>
                          <strong>{item.name}</strong>
                          <p>
                            {item.quantity} × {ngn(item.unitPriceMinor)} ={' '}
                            {ngn(item.lineTotalMinor)}
                          </p>
                          <small>Product {item.productId}</small>
                        </li>
                      ))}
                    </ul>
                    {cancellation && (
                      <p role="alert">
                        A cancellation or failed-delivery request blocks
                        progress on this portion.
                      </p>
                    )}
                    {!prepared &&
                      order.status === 'paid' &&
                      nextStatuses(order.fulfilment.kind, p.status).length >
                        0 && (
                        <PortionForm
                          key={`portion-${revision(order, progress)}-${epoch}`}
                          order={order}
                          portion={p}
                          blocked={
                            blocked || cancellation || p.version >= 4294967295
                          }
                          prepare={prepare}
                        />
                      )}
                    <details>
                      <summary>Create return or cancellation request</summary>
                      <p>
                        Returns normally require delivery or collection within{' '}
                        {progress.policy.windowDays} elapsed days. Only
                        administrators may record an out-of-window exception or
                        failed delivery. The server checks eligibility and
                        existing quantity claims.
                      </p>
                      {!prepared && (
                        <RequestForm
                          key={`request-${revision(order, progress)}-${epoch}`}
                          order={order}
                          portion={snapshot}
                          blocked={blocked || order.status !== 'paid'}
                          prepare={prepare}
                        />
                      )}
                    </details>
                  </section>
                );
              })}
            </section>
          )}
          <section aria-label="Order return requests">
            <h2>
              {requestId
                ? 'Selected return request'
                : 'Return and cancellation requests'}
            </h2>
            <p>
              Requested product quantities and supporting evidence are not
              returned by this API. Confirm them through operational records
              before approval. No identity document or upload is collected here.
            </p>
            {!progress.requests.length && (
              <p>No requests recorded for this order.</p>
            )}
            {(selected ? [selected] : progress.requests).map((r) => (
              <section className="operation-card" key={r.id}>
                <RequestSummary request={r} />
                <p>Portion {r.suborderId ?? 'Not applicable (late payment)'}</p>
                {!requestId && (
                  <Link to={`/admin/returns/${r.id}?orderId=${order.id}`}>
                    Open request {r.id}
                  </Link>
                )}
                {r.kind === 'late_payment' ? (
                  <p>
                    Late-payment finance handling is unavailable in this
                    operational view.
                  </p>
                ) : !prepared && r.status === 'requested' ? (
                  <ReviewForm
                    key={`${revision(order, progress)}-${epoch}`}
                    request={r}
                    blocked={blocked || r.version >= 4294967295}
                    prepare={prepare}
                  />
                ) : !prepared &&
                  r.kind === 'return' &&
                  r.status === 'approved' ? (
                  <InspectionForm
                    key={`${revision(order, progress)}-${epoch}`}
                    request={r}
                    blocked={blocked || r.version >= 4294967295}
                    prepare={prepare}
                  />
                ) : (
                  <p>
                    No further review or inspection is available in this state.
                    Refund reconciliation and recovery remain finance
                    operations.
                  </p>
                )}
              </section>
            ))}
          </section>
          <section className="operation-card">
            <h2>Recorded lifecycle events</h2>
            <p>
              Up to the first 200 recorded events, in server order. Times are
              shown in Lagos time. Actor IDs and requested line quantities are
              not exposed by this projection.
            </p>
            {progress.events.length ? (
              <ol className="operation-events">
                {progress.events.map((event, i) => (
                  <li key={`${event.createdAt}-${i}`}>
                    <strong>{label(event.event)}</strong>
                    <p>
                      <Timestamp value={event.createdAt} />
                    </p>
                    <p>
                      Portion {event.suborderId ?? 'Order-wide'} · Request{' '}
                      {event.requestId ?? 'None'}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p>No lifecycle events returned.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
function Timestamp({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Date(value).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}
    </time>
  );
}
function OperationPreview({
  operation: op,
  order,
}: {
  operation: Operation;
  order: Order;
}) {
  return (
    <>
      <dl className="operation-details">
        {'status' in op.body && (
          <div>
            <dt>New status</dt>
            <dd>{label(op.body.status)}</dd>
          </div>
        )}
        {'decision' in op.body && (
          <div>
            <dt>Decision</dt>
            <dd>{label(op.body.decision)}</dd>
          </div>
        )}
        {'disposition' in op.body && (
          <div>
            <dt>Disposition</dt>
            <dd>{label(op.body.disposition)}</dd>
          </div>
        )}
        {'expectedVersion' in op.body && (
          <div>
            <dt>Expected version</dt>
            <dd>{op.body.expectedVersion}</dd>
          </div>
        )}
        <div>
          <dt>Reason</dt>
          <dd>
            {label(
              'reasonCode' in op.body ? op.body.reasonCode : op.body.reason,
            )}
          </dd>
        </div>
        {'estimate' in op.body && op.body.estimate && (
          <div>
            <dt>Updated estimate</dt>
            <dd>{op.body.estimate}</dd>
          </div>
        )}
      </dl>
      {op.kind === 'create' && (
        <>
          <p>
            Kind: {label(op.body.kind)} · Portion {op.body.suborderId}
          </p>
          <ul>
            {op.body.lines.map((line) => (
              <li key={line.productId}>
                {order.suborders
                  .find((p) => p.id === op.body.suborderId)
                  ?.items.find((p) => p.productId === line.productId)?.name ??
                  line.productId}
                : {line.quantity} units
              </li>
            ))}
          </ul>
          {op.body.exceptionReason && (
            <p>Recorded exception: {op.body.exceptionReason}</p>
          )}
        </>
      )}
    </>
  );
}
