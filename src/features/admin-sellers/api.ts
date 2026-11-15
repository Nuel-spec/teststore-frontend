import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  auditSchema,
  decisionSchema,
  listSchema,
  sellerSchema,
} from './contracts';
import type { Audit, Decision, Seller } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

const root = '/api/v1/admin/sellers';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Administrator seller data could not be confirmed.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const messages: Record<string, string> = {
  INVALID_INPUT: 'Check the application link and decision fields.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  FORBIDDEN:
    'Administrator permission is required. Your access may have changed.',
  NOT_FOUND: 'This seller application is unavailable.',
  SELF_APPROVAL_FORBIDDEN: 'You cannot decide your own seller application.',
  STALE_SELLER_VERSION:
    'This application changed elsewhere. Refresh the application and history before deciding again.',
  INVALID_SELLER_TRANSITION:
    'This status change is no longer permitted. Refresh and review the application.',
  RATE_LIMITED:
    'Too many seller decisions. Wait 15 minutes before trying again.',
};
export function adminSellerError(error: unknown) {
  const parsed = errorSchema.safeParse(error);
  return (
    (parsed.success && messages[parsed.data.data?.error.code ?? '']) ||
    'Application data or the decision outcome could not be confirmed. Refresh the application and history before making another decision.'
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
export const adminSellersApi = baseApi
  .enhanceEndpoints({
    addTagTypes: [
      'AdminSellers',
      'AdminSellerAudit',
      'SellerCapabilities',
      'SellerProfile',
      'SellerProducts',
      'SellerOrders',
      'SellerFinance',
      'SellerBank',
      'PublicCatalogue',
    ],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      adminSellers: build.query<
        z.infer<typeof listSchema>,
        { scope: string; after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !authenticated(api.extra) ||
            (input.after !== undefined &&
              !z.uuid().safeParse(input.after).success)
          )
            return { error: invalid };
          const result = await request({
            url: root,
            params: { after: input.after },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z.object({ data: listSchema }).safeParse(result.data);
          if (!parsed.success) return { error: invalid };
          const data = parsed.data.data;
          return data.items.every((item, i) =>
            i
              ? item.id > data.items[i - 1]!.id
              : input.after === undefined || item.id > input.after,
          ) &&
            (data.nextCursor === null ||
              data.nextCursor === data.items.at(-1)?.id)
            ? { data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminSellers'],
      }),
      adminSeller: build.query<Seller, { scope: string; id: string }>({
        async queryFn(input, api, _options, request) {
          if (
            !authenticated(api.extra) ||
            !z.uuid().safeParse(input.id).success
          )
            return { error: invalid };
          const result = await request(`${root}/${input.id}`);
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: sellerSchema })
            .safeParse(result.data);
          return parsed.success && parsed.data.data.id === input.id
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminSellers'],
      }),
      adminSellerAudit: build.query<Audit, { scope: string; id: string }>({
        async queryFn(input, api, _options, request) {
          if (
            !authenticated(api.extra) ||
            !z.uuid().safeParse(input.id).success
          )
            return { error: invalid };
          const result = await request(`${root}/${input.id}/decisions`);
          if (result.error) return { error: safeError(result.error) };
          const parsed = z.object({ data: auditSchema }).safeParse(result.data);
          return parsed.success &&
            parsed.data.data.every(
              (row, i, rows) =>
                !i || row.sellerVersion > rows[i - 1]!.sellerVersion,
            )
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminSellerAudit'],
      }),
      decideAdminSeller: build.mutation<
        Seller,
        { scope: string; id: string; userId: string; body: Decision }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !authenticated(api.extra) ||
            !z.uuid().safeParse(input.id).success
          )
            return { error: invalid };
          if (input.userId === input.scope)
            return {
              error: {
                status: 403,
                data: { error: { code: 'SELF_APPROVAL_FORBIDDEN' } },
              },
            };
          const body = decisionSchema.safeParse(input.body);
          if (!body.success) return { error: invalid };
          const result = await request({
            url: `${root}/${input.id}/status`,
            method: 'PATCH',
            body: body.data,
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({ data: sellerSchema })
            .safeParse(result.data);
          return parsed.success &&
            parsed.data.data.id === input.id &&
            parsed.data.data.userId === input.userId &&
            parsed.data.data.status === body.data.status &&
            parsed.data.data.version === body.data.expectedVersion + 1
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: [
          'AdminSellers',
          'AdminSellerAudit',
          'SellerCapabilities',
          'SellerProfile',
          'SellerProducts',
          'SellerOrders',
          'SellerFinance',
          'SellerBank',
          'PublicCatalogue',
        ],
      }),
    }),
  });
