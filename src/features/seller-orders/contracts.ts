import { z } from 'zod';

const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const numericVersion = z.number().int().positive().max(4294967295);
const responseVersion = z.union([
  numericVersion,
  z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(numericVersion),
]);
export const statuses = [
  'paid',
  'processing',
  'ready_for_handoff',
  'shipped',
  'delivered',
  'ready_for_pickup',
  'collected',
  'cancelled',
] as const;
export const statusSchema = z.enum(statuses);
export const labels: Record<Status, string> = {
  paid: 'Payment verified',
  processing: 'Processing',
  ready_for_handoff: 'Ready for handoff',
  shipped: 'Shipped',
  delivered: 'Delivered',
  ready_for_pickup: 'Ready for pickup',
  collected: 'Collected',
  cancelled: 'Cancelled',
};
export const portionSchema = z.object({
  suborderId: z.uuid(),
  orderId: z.uuid(),
  status: statusSchema,
  version: responseVersion,
  snapshot: z.object({
    id: z.uuid(),
    sellerId: z.uuid(),
    itemsSubtotalMinor: money,
    items: z
      .array(
        z.object({
          productId: z.uuid(),
          sellerId: z.uuid(),
          name: z.string().min(1).max(150),
          quantity: z.number().int().min(1).max(99),
          unitPriceMinor: money,
          lineTotalMinor: money,
        }),
      )
      .min(1)
      .max(50),
  }),
});
export const listSchema = z.object({
  items: z.array(portionSchema).max(50),
  nextCursor: z.uuid().nullable(),
});
export const transitionSchema = z
  .object({
    status: z.enum(['processing', 'ready_for_handoff']),
    expectedVersion: z.number().int().positive().max(4294967294),
    reasonCode: z.literal('seller_ready'),
  })
  .strict();
export type Status = z.infer<typeof statusSchema>;
export type Portion = z.infer<typeof portionSchema>;
export type Scope = { scope: string; sellerId: string };
export type Transition = z.infer<typeof transitionSchema>;
export function nextStatus(status: Status): Transition['status'] | undefined {
  return status === 'paid'
    ? 'processing'
    : status === 'processing'
      ? 'ready_for_handoff'
      : undefined;
}
