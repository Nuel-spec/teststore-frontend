import { z } from 'zod';
import { plainText } from '../support/contracts';
export const version = z.number().int().min(1).max(4294967295);
const writableVersion = version.max(4294967294);
const instant = z.iso.datetime({ precision: 0 });
export const bannerInput = z
  .object({
    title: plainText(150),
    body: plainText(500),
    imageId: z.uuid(),
    targetType: z.enum(['product', 'category']),
    targetId: z.uuid(),
    status: z.enum(['draft', 'published', 'archived']),
    startsAt: instant.nullable(),
    endsAt: instant.nullable(),
  })
  .strict()
  .refine(
    (v) => !v.startsAt || !v.endsAt || v.startsAt < v.endsAt,
    'End must be after start (UTC).',
  );
export const banner = bannerInput.safeExtend({
  id: z.uuid(),
  version,
  imageProductId: z.uuid(),
  startsAt: z.iso.datetime().nullable(),
  endsAt: z.iso.datetime().nullable(),
});
export const review = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  rating: z.number().int().min(1).max(5),
  body: z.string(),
  status: z.enum(['pending', 'approved', 'rejected']),
  version,
});
export const moderation = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    expectedVersion: writableVersion,
    reasonCode: z.enum([
      'appropriate',
      'spam',
      'abuse',
      'personal_data',
      'irrelevant',
    ]),
  })
  .strict()
  .refine(
    (v) =>
      v.decision === 'approved'
        ? v.reasonCode === 'appropriate'
        : v.reasonCode !== 'appropriate',
    'Approval requires Appropriate; rejection needs a rejection reason.',
  );
export const campaignInput = z
  .object({
    clientId: z.uuid(),
    subject: plainText(150),
    body: plainText(2000),
  })
  .strict();
export const campaignReceipt = z.object({
  id: z.uuid(),
  status: z.enum(['draft', 'dispatched']),
  version,
});
const count = z
  .union([
    z.number().int().nonnegative().safe(),
    z
      .string()
      .regex(/^(0|[1-9][0-9]*)$/)
      .transform(Number),
  ])
  .refine(Number.isSafeInteger);
export const campaign = campaignReceipt.extend({
  deliveryStates: z.array(z.object({ status: z.string(), count })).max(20),
});
export const emailJob = z.object({
  id: z.uuid(),
  status: z.string(),
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
  attemptsHistory: z
    .array(
      z.object({ attempt: z.number().int().positive(), status: z.string() }),
    )
    .max(1000),
});
export const threadDecision = z
  .object({
    status: z.enum(['open', 'closed']),
    assignedTo: z.uuid().nullable().optional(),
    expectedVersion: writableVersion,
  })
  .strict();
export const pageInput = z.object({
  after: z.uuid().optional(),
  status: z.string().optional(),
});
export type Banner = z.infer<typeof banner>;
export type Review = z.infer<typeof review>;
export type ContentOperation =
  | {
      kind: 'banner';
      id?: string;
      body: z.infer<typeof bannerInput> & { expectedVersion?: number };
    }
  | { kind: 'moderate'; id: string; body: z.infer<typeof moderation> }
  | { kind: 'create'; body: z.infer<typeof campaignInput> }
  | { kind: 'dispatch'; id: string; body: { expectedVersion: number } }
  | { kind: 'suppress'; body: { userId: string } };
export const receipt = z.object({
  id: z.uuid(),
  status: z.string(),
  version: version.optional(),
  recipients: z.number().int().min(0).max(500).optional(),
});
export type Receipt = z.infer<typeof receipt>;
