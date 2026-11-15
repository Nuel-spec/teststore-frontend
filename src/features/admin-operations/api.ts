import { z } from 'zod';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  orderSchema,
  progressSchema,
  listSchema,
  requestSchema,
  orderChange,
  portionChange,
  createRequest,
  reviewRequest,
  inspectRequest,
  version,
} from './contracts';
import type { Order, Progress, ReturnRequest, Operation } from './contracts';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Operation data could not be confirmed.',
};
const messages: Record<string, string> = {
  INVALID_INPUT: 'Check the operation fields and order link.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  FORBIDDEN:
    'Administrator permission is required. Your access may have changed.',
  NOT_FOUND: 'This order or request is unavailable.',
  STALE_ORDER_VERSION:
    'The order changed elsewhere. Refresh and review before another action.',
  STALE_FULFILMENT_VERSION:
    'This portion changed elsewhere. Refresh and review before another action.',
  STALE_RETURN_VERSION:
    'This return changed elsewhere. Refresh and review before another action.',
  INVALID_ORDER_TRANSITION:
    'Only an unpaid pending order can be cancelled or failed.',
  INVALID_FULFILMENT_TRANSITION:
    'This fulfilment step is not permitted. Refresh and review the current state.',
  ORDER_NOT_FULFILLABLE: 'Only a paid order can enter fulfilment or returns.',
  CANCELLATION_PENDING:
    'A cancellation or failed-delivery request blocks progress.',
  CANCELLATION_CLOSED: 'Cancellation is no longer available for this portion.',
  RETURN_NOT_DELIVERED: 'A normal return needs delivery or collection first.',
  RETURN_WINDOW_CLOSED:
    'The return window has closed. An administrator exception needs a recorded reason.',
  RETURN_QUANTITY_EXCEEDED:
    'Requested quantities exceed the remaining eligible units.',
  IDEMPOTENCY_CONFLICT:
    'This request key already belongs to another operation. Refresh and investigate.',
  INVALID_RETURN_TRANSITION: 'This request cannot enter the selected step.',
  RETURN_NOT_RECEIVED:
    'Missing goods cannot complete inspection or start a refund.',
  REFUND_LIMIT_EXCEEDED: 'The refund allocation exceeds the original payment.',
  PAYMENT_NOT_REFUNDABLE: 'The original payment cannot fund this refund.',
  STOCK_CAPACITY: 'Stock capacity prevents this operation.',
  RATE_LIMITED:
    'Too many operations. Wait before refreshing and reviewing again.',
};
const errorEnvelope = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
export function operationError(value: unknown) {
  const p = errorEnvelope.safeParse(value);
  return (
    (p.success && messages[p.data.data?.error.code ?? '']) ||
    'The outcome could not be confirmed. Refresh order and progress before making another change.'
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
function safeError(value: FetchBaseQueryError): FetchBaseQueryError {
  const p = errorEnvelope.safeParse(value),
    code = p.success ? p.data.data?.error.code : undefined;
  return typeof value.status === 'number'
    ? {
        status: value.status,
        data: {
          error: { code: code && messages[code] ? code : 'REQUEST_FAILED' },
        },
      }
    : invalid;
}
function ready(extra: unknown, id: string) {
  return (
    extra instanceof BearerCredentials &&
    !!extra.accessToken &&
    z.uuid().safeParse(id).success
  );
}
export type Owner = { scope: string; id: string };
export const operationsApi = baseApi
  .enhanceEndpoints({
    addTagTypes: [
      'AdminOperations',
      'SellerOrders',
      'SellerProducts',
      'SellerFinance',
      'PublicCatalogue',
    ],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      adminOrder: build.query<Order, Owner>({
        async queryFn(input, api, _options, request) {
          if (!ready(api.extra, input.id)) return { error: invalid };
          const r = await request(`/api/v1/admin/orders/${input.id}`);
          if (r.error) return { error: safeError(r.error) };
          const p = z.object({ data: orderSchema }).safeParse(r.data);
          return p.success && p.data.data.id === input.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminOperations'],
      }),
      adminProgress: build.query<Progress, Owner>({
        async queryFn(input, api, _options, request) {
          if (!ready(api.extra, input.id)) return { error: invalid };
          const r = await request(`/api/v1/admin/fulfilment/${input.id}`);
          if (r.error) return { error: safeError(r.error) };
          const p = z.object({ data: progressSchema }).safeParse(r.data);
          return p.success && p.data.data.orderId === input.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminOperations'],
      }),
      adminReturns: build.query<
        z.infer<typeof listSchema>,
        { scope: string; after?: string }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken ||
            (input.after !== undefined &&
              !z.uuid().safeParse(input.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: '/api/v1/admin/returns',
            params: { after: input.after },
          });
          if (r.error) return { error: safeError(r.error) };
          const p = z.object({ data: listSchema }).safeParse(r.data);
          if (!p.success) return { error: invalid };
          const d = p.data.data;
          return d.items.every((v, i) =>
            i ? v.id > d.items[i - 1]!.id : !input.after || v.id > input.after,
          ) &&
            (d.nextCursor === null || d.nextCursor === d.items.at(-1)?.id)
            ? { data: d }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminOperations'],
      }),
      adminOperate: build.mutation<
        | Order
        | ReturnRequest
        | {
            suborderId: string;
            status: z.infer<typeof portionChange>['status'];
            version: number;
          },
        { scope: string; operation: Operation }
      >({
        async queryFn({ operation: op }, api, _options, request) {
          if (!ready(api.extra, op.id)) return { error: invalid };
          const schema =
            op.kind === 'order'
              ? orderChange
              : op.kind === 'portion'
                ? portionChange
                : op.kind === 'create'
                  ? createRequest
                  : op.kind === 'review'
                    ? reviewRequest
                    : inspectRequest;
          if (
            !schema.safeParse(op.body).success ||
            (op.kind === 'create' && !/^[A-Za-z0-9_-]{8,80}$/.test(op.key))
          )
            return { error: invalid };
          const url =
            op.kind === 'order'
              ? `/api/v1/admin/orders/${op.id}/status`
              : op.kind === 'portion'
                ? `/api/v1/admin/fulfilment/${op.id}/status`
                : op.kind === 'create'
                  ? `/api/v1/admin/returns/orders/${op.id}`
                  : `/api/v1/admin/returns/${op.id}/${op.kind === 'review' ? 'review' : 'inspection'}`;
          const r = await request({
            url,
            method:
              op.kind === 'create' || op.kind === 'inspect' ? 'POST' : 'PATCH',
            body: op.body,
            ...(op.kind === 'create'
              ? { headers: { 'Idempotency-Key': op.key } }
              : {}),
          });
          if (r.error) return { error: safeError(r.error) };
          if (op.kind === 'order') {
            const p = z.object({ data: orderSchema }).safeParse(r.data);
            return p.success &&
              p.data.data.id === op.id &&
              p.data.data.version > op.body.expectedVersion &&
              [op.body.status, 'expired'].includes(p.data.data.status)
              ? { data: p.data.data }
              : { error: invalid };
          }
          if (op.kind === 'portion') {
            const p = z
              .object({
                data: z.object({
                  suborderId: z.uuid(),
                  status: portionChange.shape.status,
                  version,
                }),
              })
              .safeParse(r.data);
            return p.success &&
              p.data.data.suborderId === op.id &&
              p.data.data.status === op.body.status &&
              p.data.data.version === op.body.expectedVersion + 1
              ? { data: p.data.data }
              : { error: invalid };
          }
          const p = z.object({ data: requestSchema }).safeParse(r.data);
          return p.success &&
            (op.kind === 'create'
              ? p.data.data.orderId === op.id &&
                p.data.data.suborderId === op.body.suborderId &&
                p.data.data.kind === op.body.kind &&
                p.data.data.reason === op.body.reason
              : p.data.data.id === op.id &&
                p.data.data.version === op.body.expectedVersion + 1 &&
                (op.kind === 'inspect'
                  ? p.data.data.kind === 'return' &&
                    p.data.data.status === 'refund_pending'
                  : op.body.decision === 'rejected'
                    ? p.data.data.status === 'rejected'
                    : p.data.data.status ===
                      (p.data.data.kind === 'cancellation'
                        ? 'refund_pending'
                        : 'approved')))
            ? { data: p.data.data }
            : { error: invalid };
        },
        invalidatesTags: [
          'AdminOperations',
          'SellerOrders',
          'SellerProducts',
          'SellerFinance',
          'PublicCatalogue',
        ],
      }),
    }),
  });
