import { z } from 'zod';
const uuid = z.uuid();
export const progressSchema = z.object({
  orderId: uuid,
  paymentStatus: z.enum([
    'pending_payment',
    'paid',
    'cancelled',
    'failed',
    'expired',
  ]),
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
      status: z.enum([
        'paid',
        'processing',
        'ready_for_handoff',
        'shipped',
        'delivered',
        'ready_for_pickup',
        'collected',
        'cancelled',
      ]),
      version: z.number().int().positive(),
      estimate: z.string().nullable(),
      completedAt: z.string().datetime().nullable(),
    }),
  ),
  events: z.array(
    z.object({
      suborderId: uuid.nullable(),
      requestId: uuid.nullable(),
      event: z.string(),
      createdAt: z.string().datetime(),
    }),
  ),
});
export type Progress = z.infer<typeof progressSchema>;
export function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending_payment: 'Awaiting payment',
    paid: 'Payment verified',
    processing: 'Processing',
    ready_for_handoff: 'Ready for handoff',
    shipped: 'Shipped',
    delivered: 'Delivered',
    ready_for_pickup: 'Ready for pickup',
    collected: 'Collected',
    cancelled: 'Cancelled',
    failed: 'Failed',
    expired: 'Expired',
    in_progress: 'In progress',
    completed: 'Completed',
  };
  return labels[status] ?? status.replaceAll('_', ' ');
}
