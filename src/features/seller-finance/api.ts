import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  bankInputSchema,
  bankListSchema,
  bankSchema,
  payoutDetailSchema,
  payoutListSchema,
  statementSchema,
} from './contracts';
import type { Bank, BankInput, Scope, Statement } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

const root = '/api/v1/seller';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Seller finance response could not be confirmed.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const messages: Record<string, string> = {
  INVALID_INPUT: 'Check the payout-account fields before submitting.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  FORBIDDEN: 'This finance operation is not permitted for your account.',
  SELLER_NOT_APPROVED:
    'Seller approval is required. Your access may have changed.',
  NOT_FOUND: 'This financial record is unavailable to your account.',
  IDEMPOTENCY_CONFLICT:
    'This submission conflicts with an earlier request. Review the current account before submitting again.',
  RATE_LIMITED:
    'Too many finance requests. Wait 15 minutes before trying again.',
  PAYOUTS_NOT_CONFIGURED:
    'Seller earnings and bank verification are not configured. Contact company finance.',
  LEDGER_INCONSISTENT:
    'The earnings statement needs a finance review. No balance has been estimated.',
};
export function financeError(error: unknown) {
  const parsed = errorSchema.safeParse(error);
  return (
    (parsed.success && messages[parsed.data.data?.error.code ?? '']) ||
    'Finance data could not be confirmed. Refresh and review the current records before taking another action.'
  );
}
function safeError(error: FetchBaseQueryError): FetchBaseQueryError {
  const parsed = errorSchema.safeParse(error),
    code = parsed.success ? parsed.data.data?.error.code : undefined;
  return typeof error.status === 'number'
    ? {
        status: error.status,
        data: {
          error: { code: code && messages[code] ? code : 'REQUEST_FAILED' },
        },
      }
    : invalid;
}
function authenticated(extra: unknown) {
  return extra instanceof BearerCredentials && !!extra.accessToken;
}
function validPage(
  items: { id: string }[],
  next: string | null,
  after?: string,
) {
  return (
    items.every((item, i) =>
      i ? item.id > items[i - 1]!.id : !after || item.id > after,
    ) &&
    (next === null || next === items.at(-1)?.id)
  );
}
const validCursor = (after?: string) =>
  !after || z.uuid().safeParse(after).success;
export const sellerFinanceApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['SellerFinance', 'SellerBank'] })
  .injectEndpoints({
    endpoints: (build) => ({
      sellerEarnings: build.query<Statement, Scope & { after?: string }>({
        async queryFn(input, api, _options, request) {
          if (!authenticated(api.extra) || !validCursor(input.after))
            return { error: invalid };
          const result = await request({
            url: `${root}/earnings`,
            params: { after: input.after },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: statementSchema })
            .safeParse(result.data);
          return parsed.success &&
            parsed.data.data.sellerId === input.sellerId &&
            validPage(
              parsed.data.data.entries,
              parsed.data.data.nextCursor,
              input.after,
            )
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerFinance'],
      }),
      sellerPayouts: build.query<
        z.infer<typeof payoutListSchema>,
        Scope & { after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (!authenticated(api.extra) || !validCursor(input.after))
            return { error: invalid };
          const result = await request({
            url: `${root}/payouts`,
            params: { after: input.after },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: payoutListSchema })
            .safeParse(result.data);
          return parsed.success &&
            parsed.data.data.items.every(
              (item) => item.sellerId === input.sellerId,
            ) &&
            validPage(
              parsed.data.data.items,
              parsed.data.data.nextCursor,
              input.after,
            )
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerFinance'],
      }),
      sellerPayout: build.query<
        z.infer<typeof payoutDetailSchema>,
        Scope & { id: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !authenticated(api.extra) ||
            !z.uuid().safeParse(input.id).success
          )
            return { error: invalid };
          const result = await request(`${root}/payouts/${input.id}`);
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: payoutDetailSchema })
            .safeParse(result.data);
          return parsed.success &&
            parsed.data.data.id === input.id &&
            parsed.data.data.sellerId === input.sellerId
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerFinance'],
      }),
      sellerBank: build.query<z.infer<typeof bankListSchema>, Scope>({
        async queryFn(input, api, _options, request) {
          if (!authenticated(api.extra)) return { error: invalid };
          const result = await request(`${root}/bank`);
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: bankListSchema })
            .safeParse(result.data);
          return parsed.success &&
            parsed.data.data.items.every(
              (item) => item.sellerId === input.sellerId && item.current,
            )
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerBank'],
      }),
      submitSellerBank: build.mutation<
        Bank,
        Scope & { body: BankInput; key: string }
      >({
        async queryFn(input, api, _options, request) {
          const body = bankInputSchema.safeParse(input.body);
          if (
            !authenticated(api.extra) ||
            !body.success ||
            !/^[A-Za-z0-9_-]{8,80}$/.test(input.key)
          )
            return { error: invalid };
          const result = await request({
            url: `${root}/bank`,
            method: 'POST',
            headers: { 'Idempotency-Key': input.key },
            body: body.data,
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z.object({ data: bankSchema }).safeParse(result.data);
          return parsed.success &&
            parsed.data.data.sellerId === input.sellerId &&
            parsed.data.data.accountName === body.data.accountName &&
            parsed.data.data.bankCode === input.body.bankCode &&
            parsed.data.data.lastFour === input.body.accountNumber.slice(-4)
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerBank', 'SellerFinance'],
      }),
    }),
  });
