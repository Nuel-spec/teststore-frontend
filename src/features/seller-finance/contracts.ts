import { z } from 'zod';

const uuid = z.uuid();
const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const version = z.number().int().positive().max(4294967295);
export const integerString = z.string().regex(/^(0|-?[1-9][0-9]*)$/);
const unsignedString = z.string().regex(/^(0|[1-9][0-9]*)$/);
export const providerSchema = z.enum([
  'fake',
  'paystack_test',
  'paystack_live',
]);
export type Provider = z.infer<typeof providerSchema>;
export const providerLabels: Record<Provider, string> = {
  fake: 'Simulated records — no real money transfers',
  paystack_test: 'Test provider records — no live settlement',
  paystack_live: 'Live provider records — review reconciliation status',
};
export const entryKinds = [
  'capture',
  'refund',
  'hold_released',
  'payout_paid',
  'payout_restored',
  'recovery_recorded',
  'recovery_adjusted',
  'recovery_offset',
  'recovery_released',
] as const;
export const entrySchema = z.object({
  id: uuid,
  suborderId: uuid.nullable(),
  payoutId: uuid.nullable(),
  source: z.string().min(1).max(160),
  kind: z.enum(entryKinds),
  sellerDeltaMinor: integerString,
  grossMinor: integerString,
  commissionMinor: integerString,
  deliveryMinor: integerString,
  recoveryDeltaMinor: integerString,
});
export const statementSchema = z.object({
  sellerId: uuid,
  provider: providerSchema,
  currency: z.literal('NGN'),
  grossMinor: unsignedString,
  commissionMinor: unsignedString,
  deliveryMinor: unsignedString,
  refundedNetMinor: unsignedString,
  heldMinor: unsignedString,
  availableMinor: unsignedString,
  reservedMinor: unsignedString,
  paidMinor: unsignedString,
  sellerFeesMinor: unsignedString,
  outstandingRecoveryMinor: unsignedString,
  ledgerBalanceMinor: integerString,
  recoveries: z.array(
    z.object({
      id: uuid,
      refundId: uuid,
      targetMinor: amount,
      approvedMinor: amount,
      appliedMinor: amount,
      version,
    }),
  ),
  portions: z.array(
    z.object({
      id: uuid,
      orderId: uuid,
      gross: amount,
      commission: amount,
      delivery: amount,
      net: amount,
      refunded: amount,
      paid: amount,
      reserved: amount,
      offset: amount,
      eligible: z.boolean(),
      available: amount,
      held: amount,
    }),
  ),
  entries: z.array(entrySchema).max(50),
  nextCursor: uuid.nullable(),
});
export const payoutStatuses = [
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
] as const;
export const payoutSchema = z.object({
  id: uuid,
  sellerId: uuid,
  bankId: uuid,
  provider: providerSchema,
  reference: z
    .string()
    .regex(
      /^lhp_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    ),
  amountMinor: amount.min(100000).max(50000000),
  currency: z.literal('NGN'),
  status: z.enum(payoutStatuses),
  version,
  submitted: z.boolean(),
  settled: z.boolean(),
  restored: z.boolean(),
  reviewReason: z.string().max(40).nullable(),
});
export const payoutListSchema = z.object({
  items: z.array(payoutSchema).max(50),
  nextCursor: uuid.nullable(),
});
export const payoutDetailSchema = payoutSchema.extend({
  events: z.array(z.object({ event: z.string().min(1).max(80) })).max(100),
});
export const bankInputSchema = z
  .object({
    bankCode: z
      .string()
      .regex(/^[0-9]{3,12}$/, 'Enter a bank code of 3 to 12 digits.'),
    accountNumber: z
      .string()
      .regex(/^[0-9]{10}$/, 'Enter the 10-digit account number.'),
    accountName: z.string().trim().min(2, 'Enter the account name.').max(150),
  })
  .strict();
export const bankSchema = z.object({
  id: uuid,
  sellerId: uuid,
  provider: providerSchema,
  status: z.enum(['pending', 'verified', 'review', 'approved', 'rejected']),
  version,
  lastFour: z.string().regex(/^[0-9]{4}$/),
  bankCode: z.string().regex(/^[0-9]{3,12}$/),
  accountName: z.string().min(2).max(150),
  resolvedName: z.string().max(150).nullable(),
  nameMatches: z.boolean(),
  current: z.boolean(),
});
export const bankListSchema = z.object({ items: z.array(bankSchema).max(50) });
export type Scope = { scope: string; sellerId: string };
export type Statement = z.infer<typeof statementSchema>;
export type Payout = z.infer<typeof payoutSchema>;
export type BankInput = z.infer<typeof bankInputSchema>;
export type Bank = z.infer<typeof bankSchema>;

export function formatMoney(value: string | number) {
  const n = BigInt(value),
    absolute = n < 0n ? -n : n;
  return `${n < 0n ? '-' : ''}₦${(absolute / 100n).toLocaleString('en-NG')}.${(absolute % 100n).toString().padStart(2, '0')}`;
}
export function label(value: string) {
  return value
    .replaceAll('_', ' ')
    .replace(/^./, (first) => first.toUpperCase());
}
