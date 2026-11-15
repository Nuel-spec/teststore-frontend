import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  statementSchema,
  payoutListSchema,
  payoutDetailSchema,
  payoutSchema,
  bankSchema,
  bankListSchema,
  commissionSchema,
  decision,
  payoutCreate,
  commissionInput,
  recoveryInput,
} from './contracts';
import type { Operation, Receipt } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
const messages: Record<string, string> = {
  FORBIDDEN: 'This operation requires a different staff permission.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  NOT_FOUND: 'The requested financial record is unavailable.',
  SELF_APPROVAL_FORBIDDEN: 'A different finance user must approve this payout.',
  INVALID_INPUT: 'Check the financial fields and links.',
  IDEMPOTENCY_CONFLICT:
    'This saved key belongs to a different request. Refresh and investigate.',
  STALE_BANK_VERSION: 'The bank changed. Refresh and review again.',
  BANK_NOT_VERIFIED: 'Approval requires a verified, matching beneficiary.',
  INVALID_BANK_TRANSITION: 'This bank decision is no longer available.',
  BANK_NOT_APPROVED: 'An approved current bank is required.',
  STALE_COMMISSION_VERSION: 'Commission changed. Refresh the current rule.',
  SELLER_NOT_APPROVED: 'The seller must be approved.',
  INSUFFICIENT_AVAILABLE_EARNINGS:
    'Current available earnings do not cover this request.',
  LEDGER_INCONSISTENT:
    'Ledger consistency needs investigation; no balance is inferred.',
  STALE_RECOVERY_VERSION: 'Recovery changed. Refresh the statement.',
  RECOVERY_LIMIT_EXCEEDED:
    'Recovery approval must respect target and already-applied offsets.',
  STALE_PAYOUT_VERSION:
    'Payout changed. Refresh and review before another action.',
  INVALID_PAYOUT_TRANSITION:
    'This payout cannot be decided in its current state.',
  PAYOUT_NO_LONGER_ELIGIBLE:
    'Bank or source eligibility changed. Refresh and investigate.',
  RATE_LIMITED: 'Too many finance requests. Wait before trying again.',
  PAYOUTS_NOT_CONFIGURED: 'The payout provider is not configured.',
};
const errors = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Financial response could not be confirmed.',
};
export function financeError(value: unknown) {
  const p = errors.safeParse(value);
  return (
    (p.success && messages[p.data.data?.error.code ?? '']) ||
    'The financial outcome could not be confirmed. Refresh and investigate before another action.'
  );
}
export function uncertain(value: unknown) {
  const p = z
    .object({ status: z.union([z.string(), z.number()]) })
    .safeParse(value);
  return (
    !p.success || typeof p.data.status !== 'number' || p.data.status >= 500
  );
}
function safe(error: FetchBaseQueryError): FetchBaseQueryError {
  const p = errors.safeParse(error),
    code = p.success ? p.data.data?.error.code : undefined;
  return typeof error.status === 'number'
    ? {
        status: error.status,
        data: {
          error: { code: code && messages[code] ? code : 'REQUEST_FAILED' },
        },
      }
    : invalid;
}
const envelope = <T extends z.ZodType>(schema: T, data: unknown) =>
  z.object({ data: schema }).safeParse(data);
function auth(extra: unknown) {
  return extra instanceof BearerCredentials && !!extra.accessToken;
}
function validPage(
  items: { id: string }[],
  after: string | undefined,
  cursor: string | null,
) {
  return (
    items.every((v, i) =>
      i ? v.id > items[i - 1]!.id : !after || v.id > after,
    ) &&
    (cursor === null || cursor === items.at(-1)?.id)
  );
}
export const financeApi = baseApi
  .enhanceEndpoints({
    addTagTypes: ['StaffFinance', 'SellerFinance', 'SellerBank'],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      statement: build.query<
        z.infer<typeof statementSchema>,
        { scope: string; id: string; after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !auth(api.extra) ||
            !z.uuid().safeParse(input.id).success ||
            (input.after !== undefined &&
              !z.uuid().safeParse(input.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: `/api/v1/admin/earnings/${input.id}`,
            params: { after: input.after },
          });
          if (r.error) return { error: safe(r.error) };
          const p = envelope(statementSchema, r.data);
          return p.success &&
            p.data.data.sellerId === input.id &&
            validPage(p.data.data.entries, input.after, p.data.data.nextCursor)
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['StaffFinance'],
      }),
      payouts: build.query<
        z.infer<typeof payoutListSchema>,
        { scope: string; after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !auth(api.extra) ||
            (input.after !== undefined &&
              !z.uuid().safeParse(input.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: '/api/v1/admin/payouts',
            params: { after: input.after },
          });
          if (r.error) return { error: safe(r.error) };
          const p = envelope(payoutListSchema, r.data);
          return p.success &&
            validPage(p.data.data.items, input.after, p.data.data.nextCursor)
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['StaffFinance'],
      }),
      payout: build.query<
        z.infer<typeof payoutDetailSchema>,
        { scope: string; id: string }
      >({
        async queryFn(input, api, _options, request) {
          if (!auth(api.extra) || !z.uuid().safeParse(input.id).success)
            return { error: invalid };
          const r = await request(`/api/v1/admin/payouts/${input.id}`);
          if (r.error) return { error: safe(r.error) };
          const p = envelope(payoutDetailSchema, r.data);
          return p.success && p.data.data.id === input.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['StaffFinance'],
      }),
      banks: build.query<z.infer<typeof bankListSchema>, string>({
        async queryFn(_input, api, _options, request) {
          if (!auth(api.extra)) return { error: invalid };
          const r = await request('/api/v1/finance/banks');
          if (r.error) return { error: safe(r.error) };
          const p = envelope(bankListSchema, r.data);
          return p.success ? { data: p.data.data } : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['StaffFinance'],
      }),
      commission: build.query<z.infer<typeof commissionSchema>, string>({
        async queryFn(_input, api, _options, request) {
          if (!auth(api.extra)) return { error: invalid };
          const r = await request('/api/v1/admin/commission');
          if (r.error) return { error: safe(r.error) };
          const p = envelope(commissionSchema, r.data);
          return p.success ? { data: p.data.data } : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['StaffFinance'],
      }),
      operate: build.mutation<Receipt, { scope: string; op: Operation }>({
        async queryFn({ op }, api, _options, request) {
          if (
            !auth(api.extra) ||
            ('id' in op && !z.uuid().safeParse(op.id).success)
          )
            return { error: invalid };
          const schema =
            op.kind === 'create'
              ? payoutCreate
              : op.kind === 'commission'
                ? commissionInput
                : op.kind === 'recovery'
                  ? recoveryInput
                  : op.kind === 'bank' || op.kind === 'payout'
                    ? decision
                    : z.object({}).strict();
          if (
            !schema.safeParse(op.body).success ||
            (op.kind === 'create' && !/^[A-Za-z0-9_-]{8,80}$/.test(op.key))
          )
            return { error: invalid };
          const url =
            op.kind === 'create'
              ? '/api/v1/admin/payouts'
              : op.kind === 'commission'
                ? '/api/v1/admin/commission'
                : op.kind === 'reconcile'
                  ? `/api/v1/admin/payouts/${op.id}/reconcile`
                  : op.kind === 'payout'
                    ? `/api/v1/finance/payouts/${op.id}`
                    : op.kind === 'recovery'
                      ? `/api/v1/finance/recoveries/${op.id}`
                      : `/api/v1/finance/banks/${op.id}${op.kind === 'resolve' ? '/resolve' : ''}`;
          const r = await request({
            url,
            method:
              op.kind === 'create' ||
              op.kind === 'reconcile' ||
              op.kind === 'resolve'
                ? 'POST'
                : op.kind === 'commission'
                  ? 'PUT'
                  : 'PATCH',
            body: op.body,
            ...(op.kind === 'create'
              ? { headers: { 'Idempotency-Key': op.key } }
              : {}),
          });
          if (r.error) return { error: safe(r.error) };
          if (op.kind === 'resolve') {
            const p = envelope(bankListSchema, r.data);
            return p.success
              ? { data: { record: 'banks' } }
              : { error: invalid };
          }
          if (op.kind === 'commission') {
            const p = envelope(commissionSchema, r.data);
            return p.success &&
              p.data.data.version === op.body.expectedVersion + 1 &&
              p.data.data.sellerBps === op.body.sellerBps
              ? {
                  data: {
                    record: 'commission',
                    version: p.data.data.version,
                    sellerBps: p.data.data.sellerBps,
                  },
                }
              : { error: invalid };
          }
          if (op.kind === 'recovery') {
            const p = envelope(
              z.object({
                id: z.literal(op.id),
                approvedMinor: z.literal(
                  op.body.decision === 'approved' ? op.body.amountMinor : 0,
                ),
              }),
              r.data,
            );
            return p.success
              ? {
                  data: {
                    record: 'recovery',
                    id: op.id,
                    sellerId: op.sellerId,
                    version: op.body.expectedVersion + 1,
                    approvedMinor: p.data.data.approvedMinor,
                  },
                }
              : { error: invalid };
          }
          if (op.kind === 'bank') {
            const p = envelope(bankSchema, r.data);
            return p.success &&
              p.data.data.id === op.id &&
              p.data.data.sellerId === op.sellerId &&
              p.data.data.version === op.body.expectedVersion + 1 &&
              p.data.data.status === op.body.decision
              ? {
                  data: {
                    record: 'bank',
                    id: op.id,
                    sellerId: op.sellerId,
                    version: p.data.data.version,
                    status: p.data.data.status,
                  },
                }
              : { error: invalid };
          }
          const p = envelope(payoutSchema, r.data);
          if (!p.success) return { error: invalid };
          const d = p.data.data;
          if (
            op.kind === 'create'
              ? d.sellerId !== op.body.sellerId ||
                d.amountMinor !== op.body.amountMinor
              : d.id !== op.id ||
                d.sellerId !== op.sellerId ||
                d.reference !== op.reference ||
                d.version <
                  (op.kind === 'payout'
                    ? op.body.expectedVersion + 1
                    : op.version) ||
                (op.kind === 'payout' &&
                  (d.version !== op.body.expectedVersion + 1 ||
                    d.status !== op.body.decision))
          )
            return { error: invalid };
          return {
            data: {
              record: 'payout',
              id: d.id,
              sellerId: d.sellerId,
              version: d.version,
              status: d.status,
              reference: d.reference,
            },
          };
        },
        invalidatesTags: ['StaffFinance', 'SellerFinance', 'SellerBank'],
      }),
    }),
  });
