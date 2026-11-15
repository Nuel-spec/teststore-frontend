import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { listSchema, transitionSchema } from './contracts';
import type { Scope, Transition } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

const messages: Record<string, string> = {
  INVALID_INPUT: 'Check the order action and page link.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  FORBIDDEN: 'This order action is not permitted for your account.',
  SELLER_NOT_APPROVED:
    'Seller approval is required. Your access may have changed.',
  NOT_FOUND: 'This order portion is unavailable to your account.',
  STALE_FULFILMENT_VERSION:
    'This order portion changed elsewhere. Refresh and review its current status.',
  INVALID_FULFILMENT_TRANSITION:
    'This status change is no longer available. Refresh and review the order portion.',
  ORDER_NOT_FULFILLABLE:
    'This order cannot be prepared in its current payment state.',
  CANCELLATION_PENDING:
    'A cancellation or failed-delivery review blocks further preparation. Contact company operations.',
  RATE_LIMITED:
    'Too many fulfilment requests. Wait 15 minutes before refreshing.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Seller order result could not be confirmed.',
};
function safeError(error: FetchBaseQueryError): FetchBaseQueryError {
  const parsed = errorSchema.safeParse(error);
  const code = parsed.success ? parsed.data.data?.error.code : undefined;
  return typeof error.status === 'number'
    ? {
        status: error.status,
        data: {
          error: { code: code && messages[code] ? code : 'REQUEST_FAILED' },
        },
      }
    : invalid;
}
export function orderError(error: unknown) {
  const parsed = errorSchema.safeParse(error);
  return (
    (parsed.success && messages[parsed.data.data?.error.code ?? '']) ||
    'The result could not be confirmed. Refresh and review current order data before making another change.'
  );
}
const root = '/api/v1/seller/orders';
export const sellerOrdersApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['SellerOrders'] })
  .injectEndpoints({
    endpoints: (build) => ({
      sellerOrders: build.query<
        z.infer<typeof listSchema>,
        Scope & { after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken ||
            (input.after && !z.uuid().safeParse(input.after).success)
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
          const owned = data.items.every(
            (item, i) =>
              item.snapshot.sellerId === input.sellerId &&
              item.snapshot.id === item.suborderId &&
              item.snapshot.items.every(
                (line) => line.sellerId === input.sellerId,
              ) &&
              (i === 0
                ? !input.after || item.suborderId > input.after
                : item.suborderId > data.items[i - 1]!.suborderId),
          );
          return owned &&
            (data.nextCursor === null ||
              data.nextCursor === data.items.at(-1)?.suborderId)
            ? { data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerOrders'],
      }),
      transitionSellerOrder: build.mutation<
        { suborderId: string; status: Transition['status']; version: number },
        Scope & { id: string; body: Transition }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken ||
            !z.uuid().safeParse(input.id).success
          )
            return { error: invalid };
          const body = transitionSchema.safeParse(input.body);
          if (!body.success) return { error: invalid };
          const result = await request({
            url: `${root}/${input.id}/status`,
            method: 'PATCH',
            body: body.data,
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = z
            .object({
              data: z.object({
                suborderId: z.literal(input.id),
                status: z.literal(input.body.status),
                version: z.literal(input.body.expectedVersion + 1),
              }),
            })
            .safeParse(result.data);
          return parsed.success
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerOrders'],
      }),
    }),
  });
