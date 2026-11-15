import { z } from 'zod';
const uuid = z.uuid();
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const integerVersion = z.number().int().positive().max(4294967295);
export const version = z.union([
  integerVersion,
  z
    .string()
    .regex(/^[1-9][0-9]{0,9}$/)
    .transform(Number)
    .pipe(integerVersion),
]);
const expectedVersion = z.number().int().positive().max(4294967294);
export const paymentStatus = z.enum([
  'pending_payment',
  'paid',
  'cancelled',
  'failed',
  'expired',
]);
export const portionStatuses = [
  'paid',
  'processing',
  'ready_for_handoff',
  'shipped',
  'delivered',
  'ready_for_pickup',
  'collected',
  'cancelled',
] as const;
export const returnStatuses = [
  'requested',
  'approved',
  'rejected',
  'refund_pending',
  'succeeded',
  'failed',
  'review',
] as const;
export const requestReasons = [
  'change_of_mind',
  'wrong_item',
  'damaged',
  'defective',
  'misdescribed',
  'customer_request',
  'failed_delivery',
] as const;
export const reviewReasons = [
  'eligible',
  'ineligible',
  'exception',
  'cancel_approved',
] as const;
export const inspectionReasons = [
  'inspection_passed',
  'damaged',
  'hygiene',
  'missing',
] as const;
export const fulfilmentReasons = [
  'company_update',
  'seller_ready',
  'delivery_confirmed',
  'pickup_confirmed',
] as const;
const line = z.object({
  productId: uuid,
  name: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  unitPriceMinor: money,
  lineTotalMinor: money,
});
export const snapshotPortion = z.object({
  id: uuid,
  sellerId: uuid.nullable(),
  itemsSubtotalMinor: money,
  deliveryFeeMinor: money,
  commissionMinor: money,
  items: z.array(line).min(1).max(50),
});
const address = z.object({
  recipient: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string(),
  city: z.string(),
  state: z.string(),
  country: z.literal('NG'),
});
export const orderSchema = z.object({
  id: uuid,
  status: paymentStatus,
  version,
  currency: z.literal('NGN'),
  paymentMethod: z.literal('online'),
  itemsSubtotalMinor: money,
  deliveryFeeMinor: money,
  totalMinor: money,
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  fulfilment: z.object({
    kind: z.enum(['delivery', 'pickup']),
    name: z.string(),
    city: z.string(),
    estimate: z.string(),
    address: z.union([address, z.string(), z.null()]),
  }),
  suborders: z.array(snapshotPortion).min(1),
});
export const requestSchema = z.object({
  id: uuid,
  orderId: uuid,
  suborderId: uuid.nullable(),
  kind: z.enum(['return', 'cancellation', 'late_payment']),
  reason: z.enum([...requestReasons, 'late_verified_payment']),
  status: z.enum(returnStatuses),
  version,
  amountMinor: money,
  deliveryMinor: money,
  commissionMinor: money,
  sellerNetMinor: money,
});
export const progressSchema = z.object({
  orderId: uuid,
  paymentStatus,
  status: z.enum([
    'pending_payment',
    'paid',
    'cancelled',
    'failed',
    'expired',
    'in_progress',
    'completed',
  ]),
  portions: z.array(
    z.object({
      suborderId: uuid,
      status: z.enum(portionStatuses),
      version,
      estimate: z.string().nullable(),
      completedAt: z.string().datetime().nullable(),
    }),
  ),
  requests: z.array(requestSchema),
  events: z
    .array(
      z.object({
        suborderId: uuid.nullable(),
        requestId: uuid.nullable(),
        event: z.string(),
        createdAt: z.string().datetime(),
        details: z.record(z.string(), z.unknown()),
      }),
    )
    .max(200),
  policy: z.object({
    version: z.string(),
    windowDays: z.number().int().positive(),
    codEnabled: z.literal(false),
    inspectionRequired: z.literal(true),
  }),
});
export const listSchema = z.object({
  items: z.array(requestSchema).max(50),
  nextCursor: uuid.nullable(),
});
export const orderChange = z
  .object({
    status: z.enum(['cancelled', 'failed']),
    expectedVersion,
    reasonCode: z.enum([
      'customer_request',
      'administrative',
      'checkout_failure',
    ]),
  })
  .strict();
export const portionChange = z
  .object({
    status: z.enum([
      'processing',
      'ready_for_handoff',
      'shipped',
      'delivered',
      'ready_for_pickup',
      'collected',
    ]),
    expectedVersion,
    reasonCode: z.enum(fulfilmentReasons),
    estimate: z.string().trim().min(1).max(200).optional(),
  })
  .strict();
export const createRequest = z
  .object({
    suborderId: uuid,
    kind: z.enum(['return', 'cancellation']),
    reason: z.enum(requestReasons),
    lines: z
      .array(
        z
          .object({
            productId: uuid,
            quantity: z.number().int().min(1).max(99),
          })
          .strict(),
      )
      .min(1)
      .max(50),
    exceptionReason: z.string().trim().min(5).max(200).optional(),
  })
  .strict()
  .refine(
    (v) => new Set(v.lines.map((l) => l.productId)).size === v.lines.length,
  );
export const reviewRequest = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    expectedVersion,
    reasonCode: z.enum(reviewReasons),
  })
  .strict();
export const inspectRequest = z
  .object({
    expectedVersion,
    disposition: z.enum(['resellable', 'not_resellable']),
    reasonCode: z.enum(inspectionReasons),
  })
  .strict();
export type Order = z.infer<typeof orderSchema>;
export type Progress = z.infer<typeof progressSchema>;
export type ReturnRequest = z.infer<typeof requestSchema>;
export type Portion = Progress['portions'][number];
export type Operation =
  | { kind: 'order'; id: string; body: z.infer<typeof orderChange> }
  | { kind: 'portion'; id: string; body: z.infer<typeof portionChange> }
  | {
      kind: 'create';
      id: string;
      key: string;
      body: z.infer<typeof createRequest>;
    }
  | { kind: 'review'; id: string; body: z.infer<typeof reviewRequest> }
  | { kind: 'inspect'; id: string; body: z.infer<typeof inspectRequest> };
export function label(value: string) {
  const labels: Record<string, string> = {
    paid: 'Payment verified',
    pending_payment: 'Awaiting payment',
    refund_pending: 'Refund queued / pending',
    succeeded: 'Refund succeeded',
    review: 'Refund needs review',
    failed: 'Failed',
    late_payment: 'Late payment',
    ready_for_handoff: 'Ready for handoff',
    ready_for_pickup: 'Ready for pickup',
    change_of_mind: 'Change of mind',
    not_resellable: 'Not resellable',
    cancel_approved: 'Cancellation approved',
  };
  return (
    labels[value] ??
    value.replaceAll('_', ' ').replace(/^./, (v) => v.toUpperCase())
  );
}
export function ngn(value: number) {
  const n = BigInt(value);
  return `₦${(n / 100n).toLocaleString('en-NG')}.${(n % 100n).toString().padStart(2, '0')}`;
}
export function nextStatuses(
  kind: Order['fulfilment']['kind'],
  status: Portion['status'],
): z.infer<typeof portionChange>['status'][] {
  switch (status) {
    case 'paid':
      return ['processing'];
    case 'processing':
      return [
        'ready_for_handoff',
        kind === 'pickup' ? 'ready_for_pickup' : 'shipped',
      ];
    case 'ready_for_handoff':
      return [kind === 'pickup' ? 'ready_for_pickup' : 'shipped'];
    case 'shipped':
      return kind === 'delivery' ? ['delivered'] : [];
    case 'ready_for_pickup':
      return kind === 'pickup' ? ['collected'] : [];
    default:
      return [];
  }
}
export function coherent(order: Order, progress: Progress) {
  const ids = order.suborders.map((p) => p.id);
  return (
    order.id === progress.orderId &&
    order.status === progress.paymentStatus &&
    new Set(ids).size === ids.length &&
    new Set(progress.portions.map((p) => p.suborderId)).size ===
      progress.portions.length &&
    (order.status !== 'paid'
      ? progress.portions.length === 0
      : progress.portions.length === ids.length) &&
    progress.portions.every((p) => ids.includes(p.suborderId)) &&
    progress.requests.every(
      (r) =>
        r.orderId === order.id &&
        (r.suborderId === null
          ? r.kind === 'late_payment'
          : ids.includes(r.suborderId)),
    )
  );
}
export function revision(order: Order, progress: Progress) {
  return JSON.stringify([
    order.version,
    progress.portions.map((p) => [p.suborderId, p.version, p.status]),
    progress.requests.map((r) => [r.id, r.version, r.status]),
  ]);
}
