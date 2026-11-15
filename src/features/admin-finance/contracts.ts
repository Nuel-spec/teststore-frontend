import { z } from 'zod';
import {
  statementSchema,
  payoutListSchema,
  payoutDetailSchema,
  payoutSchema,
  bankSchema,
  bankListSchema,
} from '../seller-finance/data';
export {
  statementSchema,
  payoutListSchema,
  payoutDetailSchema,
  payoutSchema,
  bankSchema,
  bankListSchema,
};
export const commissionSchema = z.object({
  version: z.number().int().positive(),
  sellerBps: z.number().int().min(0).max(10000),
  companyBps: z.literal(0),
  basis: z.literal('items_excluding_delivery'),
});
export const decision = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    expectedVersion: z.number().int().positive().safe(),
  })
  .strict();
export const payoutCreate = z
  .object({
    sellerId: z.uuid(),
    amountMinor: z.number().int().min(100000).max(50000000),
    suborderIds: z.array(z.uuid()).min(1).max(50).optional(),
  })
  .strict()
  .refine(
    (v) =>
      !v.suborderIds || new Set(v.suborderIds).size === v.suborderIds.length,
  );
export const commissionInput = z
  .object({
    sellerBps: z.number().int().min(0).max(10000),
    expectedVersion: z.number().int().positive().safe(),
  })
  .strict();
export const recoveryInput = decision
  .extend({ amountMinor: z.number().int().nonnegative().safe() })
  .strict();
export type Operation =
  | { kind: 'create'; key: string; body: z.infer<typeof payoutCreate> }
  | {
      kind: 'payout';
      id: string;
      sellerId: string;
      reference: string;
      body: z.infer<typeof decision>;
    }
  | {
      kind: 'reconcile';
      id: string;
      sellerId: string;
      reference: string;
      version: number;
      body: Record<string, never>;
    }
  | {
      kind: 'bank';
      id: string;
      sellerId: string;
      body: z.infer<typeof decision>;
    }
  | { kind: 'resolve'; id: string; body: Record<string, never> }
  | { kind: 'commission'; body: z.infer<typeof commissionInput> }
  | {
      kind: 'recovery';
      id: string;
      sellerId: string;
      body: z.infer<typeof recoveryInput>;
    };
export type Receipt = {
  record: 'payout' | 'bank' | 'banks' | 'commission' | 'recovery';
  id?: string;
  sellerId?: string;
  version?: number;
  status?: string;
  reference?: string;
  approvedMinor?: number;
  sellerBps?: number;
};
export const moneyInput = z
  .string()
  .max(24)
  .regex(
    /^[0-9]+(?:\.[0-9]{1,2})?$/,
    'Enter NGN with at most two decimal places.',
  );
export function toMinor(value: string) {
  const [whole = '', fraction = ''] = value.split('.');
  return Number(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')));
}
