import { z } from 'zod';
import { integerString, providerSchema } from '../seller-finance/data';
export const kinds = [
  'sales',
  'refunds',
  'commissions',
  'earnings',
  'payouts',
  'recoveries',
  'balances',
] as const;
export const columns = {
  sales: [
    'id',
    'orderId',
    'capturedMinor',
    'grossItemsMinor',
    'paidUnits',
    'occurredAt',
  ],
  refunds: [
    'id',
    'requestId',
    'refundedMinor',
    'deliveryMinor',
    'commissionReversedMinor',
    'sellerNetReversedMinor',
    'occurredAt',
  ],
  commissions: [
    'id',
    'orderId',
    'sellerId',
    'commissionMinor',
    'grossItemsMinor',
    'occurredAt',
  ],
  earnings: [
    'id',
    'sellerId',
    'suborderId',
    'payoutId',
    'kind',
    'source',
    'sellerDeltaMinor',
    'grossMinor',
    'commissionMinor',
    'deliveryMinor',
    'recoveryDeltaMinor',
    'occurredAt',
  ],
  payouts: [
    'id',
    'payoutId',
    'sellerId',
    'reference',
    'kind',
    'transferredMinor',
    'occurredAt',
  ],
  recoveries: [
    'id',
    'sellerId',
    'kind',
    'source',
    'targetDeltaMinor',
    'sellerDeltaMinor',
    'occurredAt',
  ],
  balances: [
    'id',
    'sellerId',
    'netMinor',
    'refundedNetMinor',
    'paidMinor',
    'reservedMinor',
    'offsetMinor',
    'availableMinor',
    'heldMinor',
  ],
} as const;
export type Kind = (typeof kinds)[number];
export const querySchema = z
  .object({
    kind: z.enum(kinds),
    provider: providerSchema,
    from: z.iso.datetime({ precision: 0 }),
    to: z.iso.datetime({ precision: 0 }),
    after: z.uuid().optional(),
  })
  .refine(
    (v) =>
      Date.parse(v.to) > Date.parse(v.from) &&
      Date.parse(v.to) - Date.parse(v.from) <= 31 * 86400000,
    'Use an exclusive end after the start, at most 31 days apart.',
  )
  .refine(
    (v) => v.kind !== 'balances' || v.after === undefined,
    'Current balances do not support cursors.',
  );
const count = z.union([
  z.number().int().nonnegative().safe().transform(String),
  z.string().regex(/^(0|[1-9][0-9]*)$/),
]);
export const reportSchema = z.object({
  kind: z.enum(kinds),
  provider: providerSchema,
  currency: z.literal('NGN'),
  from: z.iso.datetime({ precision: 0 }),
  to: z.iso.datetime({ precision: 0 }),
  timezone: z.literal('UTC'),
  basis: z.enum([
    'persisted_source_events',
    'current_source_positions_not_period_flows',
  ]),
  observedAt: z.string().datetime().optional(),
  totals: z.record(
    z.string(),
    z.union([integerString, z.number().int().safe().transform(String)]),
  ),
  items: z
    .array(z.record(z.string(), z.union([z.string(), z.null()])))
    .max(5000),
  nextCursor: z.uuid().nullable(),
});
export type Query = z.infer<typeof querySchema>;
export type Report = z.infer<typeof reportSchema>;
export function parseReport(value: unknown, q: Query): Report | undefined {
  const result = z.object({ data: reportSchema }).safeParse(value);
  if (!result.success) return undefined;
  const d = result.data.data;
  if (
    d.kind !== q.kind ||
    d.provider !== q.provider ||
    d.from !== q.from ||
    d.to !== q.to ||
    d.basis !==
      (q.kind === 'balances'
        ? 'current_source_positions_not_period_flows'
        : 'persisted_source_events') ||
    (q.kind === 'balances' && (!d.observedAt || d.nextCursor !== null)) ||
    (q.kind !== 'balances' && d.items.length > 50) ||
    !count.safeParse(d.totals.rowCount).success
  )
    return undefined;
  for (const row of d.items) {
    if (!z.uuid().safeParse(row.id).success) return undefined;
    for (const c of columns[q.kind]) {
      const v = row[c];
      if (c.endsWith('Minor') || c === 'paidUnits') {
        if (!integerString.safeParse(v).success) return undefined;
      } else if (c === 'occurredAt') {
        if (!z.string().datetime().safeParse(v).success) return undefined;
      } else if (c === 'id' || c.endsWith('Id')) {
        if (v !== null && !z.uuid().safeParse(v).success) return undefined;
      } else if (typeof v !== 'string') return undefined;
    }
  }
  const last = d.items.at(-1)?.id;
  if (
    d.items.some((r, i) =>
      i
        ? r.id! <= d.items[i - 1]!.id!
        : q.after !== undefined && r.id! <= q.after,
    ) ||
    (d.nextCursor !== null && d.nextCursor !== last)
  )
    return undefined;
  for (const c of columns[q.kind].filter(
    (c) => c.endsWith('Minor') || c === 'paidUnits',
  ))
    if (!integerString.safeParse(d.totals[c]).success) return undefined;
  return d;
}
export function columnLabel(key: string) {
  const names: Record<string, string> = {
    rowCount: 'Source records',
    id: 'Source ID',
    orderId: 'Order ID',
    requestId: 'Return request ID',
    sellerId: 'Seller ID',
    suborderId: 'Portion ID',
    payoutId: 'Payout ID',
    reference: 'Transfer reference',
    kind: 'Movement',
    source: 'Source reference',
    occurredAt: 'Occurred at (UTC)',
    capturedMinor: 'Captured payments',
    grossItemsMinor: 'Gross item sales',
    paidUnits: 'Units sold',
    refundedMinor: 'Customer refunds',
    deliveryMinor: 'Delivery allocation',
    commissionReversedMinor: 'Commission reversed',
    sellerNetReversedMinor: 'Seller net reversed',
    commissionMinor: 'Commission',
    sellerDeltaMinor: 'Seller movement',
    grossMinor: 'Gross movement',
    recoveryDeltaMinor: 'Recovery movement',
    transferredMinor: 'Transfer movement',
    targetDeltaMinor: 'Recovery target movement',
    netMinor: 'Original seller net',
    refundedNetMinor: 'Refunded seller net',
    paidMinor: 'Paid allocations',
    reservedMinor: 'Reserved allocations',
    offsetMinor: 'Recovery offsets',
    availableMinor: 'Available earnings',
    heldMinor: 'On hold',
  };
  return names[key] ?? key;
}
