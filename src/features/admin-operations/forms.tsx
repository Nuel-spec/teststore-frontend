import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../shared/ui/button';
import {
  createRequest,
  inspectRequest,
  label,
  nextStatuses,
  orderChange,
  portionChange,
  reviewRequest,
  fulfilmentReasons,
  requestReasons,
  reviewReasons,
  inspectionReasons,
} from './contracts';
import type { Operation, Order, Portion, ReturnRequest } from './contracts';

const fields = z.object({
  target: z.string(),
  reason: z.string(),
  estimate: z.string().max(200),
  exceptionReason: z.string().max(200),
  kind: z.string(),
  quantities: z.array(z.object({ productId: z.uuid(), quantity: z.string() })),
  ack: z
    .boolean()
    .refine(
      Boolean,
      'Confirm you reviewed the current records and operational evidence.',
    ),
});
type Values = z.infer<typeof fields>;
function ActionForm({
  title,
  targets,
  reasons,
  build,
  blocked,
  prepare,
  lines,
  exception = false,
  estimate = false,
  defaultKind = 'return',
}: {
  title: string;
  targets: readonly string[];
  reasons: readonly string[];
  build: (values: Values) => Operation;
  blocked: boolean;
  prepare: (op: Operation) => void;
  lines?: Order['suborders'][number]['items'];
  exception?: boolean;
  estimate?: boolean;
  defaultKind?: 'return' | 'cancellation';
}) {
  const form = useForm<Values>({
    resolver: zodResolver(fields),
    defaultValues: {
      target: targets[0] ?? '',
      reason: reasons[0] ?? '',
      estimate: '',
      exceptionReason: '',
      kind: defaultKind,
      quantities:
        lines?.map((l) => ({ productId: l.productId, quantity: '0' })) ?? [],
      ack: false,
    },
  });
  return (
    <form
      noValidate
      aria-label={title}
      onSubmit={form.handleSubmit((values) => {
        try {
          prepare(build(values));
        } catch (error) {
          form.setError('root', {
            message:
              error instanceof z.ZodError
                ? error.issues.map((issue) => issue.message).join(' ')
                : 'Check the operation fields.',
          });
        }
      })}
    >
      <fieldset disabled={blocked} className="operation-fields">
        <legend>{title}</legend>
        {targets.length > 0 && (
          <label>
            Action
            <select {...form.register('target')}>
              {targets.map((t) => (
                <option key={t} value={t}>
                  {label(t)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Reason
          <select {...form.register('reason')}>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        {estimate && (
          <label>
            Updated estimate (optional)
            <input maxLength={200} {...form.register('estimate')} />
          </label>
        )}
        {lines && (
          <>
            <label>
              Request kind
              <select {...form.register('kind')}>
                <option value="return">Return</option>
                <option value="cancellation">Cancellation</option>
              </select>
            </label>
            <p>
              Original purchased quantities are shown. Enter zero to omit a
              product. The server checks remaining eligible quantities.
            </p>
            {lines.map((line, i) => (
              <label key={line.productId}>
                Requested units for {line.name} (purchased {line.quantity})
                <input
                  type="number"
                  min={0}
                  max={line.quantity}
                  {...form.register(`quantities.${i}.quantity`)}
                />
              </label>
            ))}
          </>
        )}
        {exception && (
          <label>
            Exception reason (optional; 5–200 characters)
            <textarea maxLength={200} {...form.register('exceptionReason')} />
          </label>
        )}
        <label className="operation-check">
          <input
            type="checkbox"
            {...form.register('ack')}
            aria-invalid={!!form.formState.errors.ack}
          />
          I reviewed the current records and operational evidence.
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
type Common = { blocked: boolean; prepare: (op: Operation) => void };
export function UnpaidForm({ order, ...common }: Common & { order: Order }) {
  return (
    <ActionForm
      {...common}
      title="Unpaid order change"
      targets={['cancelled', 'failed']}
      reasons={['administrative', 'checkout_failure', 'customer_request']}
      build={(v) => ({
        kind: 'order',
        id: order.id,
        body: orderChange.parse({
          status: v.target,
          reasonCode: v.reason,
          expectedVersion: order.version,
        }),
      })}
    />
  );
}
export function PortionForm({
  order,
  portion,
  ...common
}: Common & { order: Order; portion: Portion }) {
  return (
    <ActionForm
      {...common}
      title="Fulfilment change"
      targets={nextStatuses(order.fulfilment.kind, portion.status)}
      reasons={fulfilmentReasons}
      estimate
      build={(v) => ({
        kind: 'portion',
        id: portion.suborderId,
        body: portionChange.parse({
          status: v.target,
          reasonCode: v.reason,
          expectedVersion: portion.version,
          ...(v.estimate.trim() ? { estimate: v.estimate.trim() } : {}),
        }),
      })}
    />
  );
}
export function RequestForm({
  order,
  portion,
  ...common
}: Common & { order: Order; portion: Order['suborders'][number] }) {
  return (
    <ActionForm
      {...common}
      title="Return or cancellation request"
      targets={[]}
      reasons={requestReasons}
      lines={portion.items}
      exception
      build={(v) => ({
        kind: 'create',
        id: order.id,
        key: crypto.randomUUID(),
        body: createRequest.parse({
          suborderId: portion.id,
          kind: v.kind,
          reason: v.reason,
          lines: v.quantities
            .filter((l) => l.quantity !== '0' && l.quantity !== '')
            .map((l) => ({
              productId: l.productId,
              quantity: /^[1-9][0-9]*$/.test(l.quantity)
                ? Number(l.quantity)
                : Number.NaN,
            })),
          ...(v.exceptionReason.trim()
            ? { exceptionReason: v.exceptionReason.trim() }
            : {}),
        }),
      })}
    />
  );
}
export function ReviewForm({
  request,
  ...common
}: Common & { request: ReturnRequest }) {
  return (
    <ActionForm
      {...common}
      title="Return review"
      targets={['approved', 'rejected']}
      reasons={reviewReasons}
      build={(v) => ({
        kind: 'review',
        id: request.id,
        body: reviewRequest.parse({
          decision: v.target,
          reasonCode: v.reason,
          expectedVersion: request.version,
        }),
      })}
    />
  );
}
export function InspectionForm({
  request,
  ...common
}: Common & { request: ReturnRequest }) {
  return (
    <ActionForm
      {...common}
      title="Physical inspection"
      targets={['resellable', 'not_resellable']}
      reasons={inspectionReasons}
      build={(v) => ({
        kind: 'inspect',
        id: request.id,
        body: inspectRequest.parse({
          disposition: v.target,
          reasonCode: v.reason,
          expectedVersion: request.version,
        }),
      })}
    />
  );
}
