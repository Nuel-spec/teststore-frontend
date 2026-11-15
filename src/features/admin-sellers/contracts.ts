import { z } from 'zod';

const numericVersion = z.number().int().positive().max(4294967295);
export const responseVersion = z.union([
  numericVersion,
  z
    .string()
    .regex(/^[1-9][0-9]{0,9}$/)
    .transform(Number)
    .pipe(numericVersion),
]);
export const statuses = [
  'pending',
  'approved',
  'rejected',
  'suspended',
] as const;
export const statusSchema = z.enum(statuses);
export const decisionStatuses = ['approved', 'rejected', 'suspended'] as const;
export const reasons = [
  'manual_review',
  'incomplete_profile',
  'policy_violation',
  'seller_request',
] as const;
export const reasonLabels: Record<Reason, string> = {
  manual_review: 'Manual application review',
  incomplete_profile: 'Incomplete profile',
  policy_violation: 'Policy violation',
  seller_request: 'Seller request',
};
export const statusLabels: Record<Status, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};
export const sellerSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  sellerType: z.enum(['individual', 'business']),
  displayName: z.string().min(1).max(100),
  businessName: z.string().max(150).nullable(),
  phone: z.string().min(1).max(24),
  status: statusSchema,
  identityStatus: z.literal('not_started'),
  version: responseVersion,
});
export const listSchema = z.object({
  items: z.array(sellerSchema).max(50),
  nextCursor: z.uuid().nullable(),
});
export const decisionSchema = z
  .object({
    status: z.enum(decisionStatuses),
    expectedVersion: z.number().int().min(1).max(4294967294),
    reasonCode: z.enum(reasons),
  })
  .strict();
export const reviewSchema = z
  .object({
    status: z.enum(decisionStatuses),
    reasonCode: z.enum(reasons),
    reviewed: z
      .boolean()
      .refine(
        (value) => value,
        'Confirm you reviewed the application and decision history.',
      ),
  })
  .strict();
export const auditSchema = z.array(
  z.object({
    id: z.uuid(),
    actorId: z.uuid(),
    fromStatus: statusSchema,
    toStatus: z.enum(decisionStatuses),
    reasonCode: z.enum(reasons),
    sellerVersion: responseVersion,
    createdAt: z.string().datetime({ offset: true }),
  }),
);
export type Status = z.infer<typeof statusSchema>;
export type Reason = (typeof reasons)[number];
export type Seller = z.infer<typeof sellerSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type Audit = z.infer<typeof auditSchema>;
export const transitions: Record<Status, readonly Decision['status'][]> = {
  pending: ['approved', 'rejected'],
  approved: ['suspended'],
  suspended: ['approved', 'rejected'],
  rejected: [],
};
export function actionLabel(status: Decision['status'], previous: Status) {
  return status === 'approved'
    ? previous === 'suspended'
      ? 'Restore seller approval'
      : 'Approve seller'
    : status === 'suspended'
      ? 'Suspend seller'
      : 'Reject application';
}
