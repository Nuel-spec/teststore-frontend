import { z } from 'zod';
import type { FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { basketCredentials } from '../basket/credentials';
import { checkoutCredentials } from './credentials';
import { safeCheckoutError } from './errors';
import {
  addressSchema,
  savedAddressSchema,
  optionsSchema,
  quoteSchema,
  createdOrderSchema,
  orderSchema,
  paymentSchema,
  receiptSchema,
} from './contracts';
import type {
  Address,
  Quote,
  Order,
  Payment,
  QuoteInput,
  OrderInput,
  OrderOwner,
} from './contracts';

const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Unexpected checkout response.',
};
const denied: FetchBaseQueryError = {
  status: 401,
  data: { error: { code: 'UNAUTHENTICATED' } },
};
type Request = (
  args: string | FetchArgs,
) => Promise<{ data?: unknown; error?: FetchBaseQueryError }>;
async function read<T>(
  request: Request,
  args: FetchArgs | string,
  schema: z.ZodType<T>,
  matches?: (value: T) => boolean,
) {
  const result = await request(args);
  if (result.error) return { error: safeCheckoutError(result.error) };
  const parsed = z.object({ data: schema }).safeParse(result.data);
  return parsed.success && (!matches || matches(parsed.data.data))
    ? { data: parsed.data.data }
    : { error: invalid };
}
function ownerHeaders(
  extra: unknown,
  scope: string,
  id: string,
  basket = false,
) {
  if (scope !== 'guest')
    return extra instanceof BearerCredentials &&
      extra.accessToken &&
      !['forbidden', 'checking', 'session-unavailable'].includes(scope)
      ? {}
      : undefined;
  const token = basket ? basketCredentials(extra)?.guestIdentity() : undefined;
  if (basket)
    return token?.id === id ? { 'X-Guest-Token': token.token } : undefined;
  const tracking = checkoutCredentials(extra)?.guestToken(id);
  return tracking ? { 'X-Order-Token': tracking } : undefined;
}

export const checkoutApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['Basket', 'CheckoutOrder', 'Addresses'] })
  .injectEndpoints({
    endpoints: (build) => ({
      checkoutOptions: build.query<z.infer<typeof optionsSchema>, void>({
        queryFn: (_arg, _api, _options, request) =>
          read(request, '/api/v1/checkout/options', optionsSchema),
      }),
      addresses: build.query<z.infer<typeof savedAddressSchema>[], string>({
        queryFn: (scope, api, _options, request) =>
          ownerHeaders(api.extra, scope, '') && scope !== 'guest'
            ? read(request, '/api/v1/me/addresses', z.array(savedAddressSchema))
            : { error: denied },
        providesTags: ['Addresses'],
      }),
      saveAddress: build.mutation<
        z.infer<typeof savedAddressSchema>,
        { scope: string; address: Address }
      >({
        queryFn: (input, api, _options, request) =>
          ownerHeaders(api.extra, input.scope, '') && input.scope !== 'guest'
            ? read(
                request,
                {
                  url: '/api/v1/me/addresses',
                  method: 'POST',
                  body: addressSchema.parse(input.address),
                },
                savedAddressSchema,
              )
            : { error: denied },
        invalidatesTags: ['Addresses'],
      }),
      createQuote: build.mutation<Quote, QuoteInput>({
        queryFn(input, api, _options, request) {
          const headers = ownerHeaders(
            api.extra,
            input.scope,
            input.basketId,
            true,
          );
          if (
            !headers ||
            basketCredentials(api.extra)?.getId(input.scope) !== input.basketId
          )
            return { error: denied };
          const { basketId, expectedVersion, optionId, address } = input;
          return read(
            request,
            {
              url: '/api/v1/checkout/quotes',
              method: 'POST',
              headers: { ...headers, 'Idempotency-Key': input.key },
              body: {
                basketId,
                expectedVersion,
                optionId,
                ...(address ? { address } : {}),
              },
            },
            quoteSchema,
            (quote) =>
              quote.basketId === input.basketId &&
              quote.basketVersion === input.expectedVersion &&
              quote.fulfilment.optionId === input.optionId,
          );
        },
      }),
      createOrder: build.mutation<Order, OrderInput>({
        async queryFn(input, api, _options, request) {
          const headers = ownerHeaders(
            api.extra,
            input.scope,
            input.basketId,
            true,
          );
          const vault = checkoutCredentials(api.extra);
          if (
            !headers ||
            !vault ||
            basketCredentials(api.extra)?.getId(input.scope) !== input.basketId
          )
            return { error: denied };
          const revision = vault.revision;
          const response = await read(
            request,
            {
              url: '/api/v1/orders',
              method: 'POST',
              headers: { ...headers, 'Idempotency-Key': input.key },
              body: {
                basketId: input.basketId,
                quoteId: input.quoteId,
                paymentMethod: 'online',
              },
            },
            createdOrderSchema,
          );
          if (response.error) return response;
          const { orderToken, ...order } = response.data;
          if (
            order.basketId !== input.basketId ||
            order.quoteId !== input.quoteId ||
            revision !== vault.revision
          )
            return { error: invalid };
          if (input.scope === 'guest') {
            if (!orderToken) return { error: invalid };
            vault.installGuest(order.id, orderToken);
          }
          return { data: order };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'Basket', id: input.scope },
        ],
      }),
      checkoutOrder: build.query<Order, OrderOwner>({
        queryFn(input, api, _options, request) {
          const headers = ownerHeaders(api.extra, input.scope, input.id);
          return headers && z.uuid().safeParse(input.id).success
            ? read(
                request,
                { url: `/api/v1/orders/${input.id}`, headers },
                orderSchema,
                (order) => order.id === input.id,
              )
            : { error: denied };
        },
        providesTags: (_result, _error, input) => [
          { type: 'CheckoutOrder', id: input.id },
        ],
      }),
      initializePayment: build.mutation<
        Payment,
        OrderOwner & { email?: string }
      >({
        async queryFn(input, api, _options, request) {
          const headers = ownerHeaders(api.extra, input.scope, input.id),
            vault = checkoutCredentials(api.extra);
          if (!headers || !vault) return { error: denied };
          return read(
            request,
            {
              url: '/api/v1/payments/initialize',
              method: 'POST',
              headers: {
                ...headers,
                'Idempotency-Key': vault.paymentKey(input.scope, input.id),
              },
              body: {
                orderId: input.id,
                ...(input.scope === 'guest' ? { email: input.email } : {}),
              },
            },
            paymentSchema,
            (payment) => payment.orderId === input.id,
          );
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'CheckoutOrder', id: input.id },
        ],
      }),
      verifyPayment: build.mutation<
        Payment,
        OrderOwner & { reference: string }
      >({
        queryFn(input, api, _options, request) {
          const headers = ownerHeaders(api.extra, input.scope, input.id);
          return headers
            ? read(
                request,
                {
                  url: '/api/v1/payments/verify',
                  method: 'POST',
                  headers,
                  body: { orderId: input.id, reference: input.reference },
                },
                paymentSchema,
                (payment) =>
                  payment.orderId === input.id &&
                  payment.reference === input.reference,
              )
            : { error: denied };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'CheckoutOrder', id: input.id },
        ],
      }),
      cancelCheckoutOrder: build.mutation<
        Order,
        OrderOwner & { expectedVersion: number }
      >({
        queryFn(input, api, _options, request) {
          const headers = ownerHeaders(api.extra, input.scope, input.id);
          return headers
            ? read(
                request,
                {
                  url: `/api/v1/orders/${input.id}/status`,
                  method: 'PATCH',
                  headers,
                  body: {
                    status: 'cancelled',
                    expectedVersion: input.expectedVersion,
                    reasonCode: 'customer_request',
                  },
                },
                orderSchema,
                (order) => order.id === input.id,
              )
            : { error: denied };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'CheckoutOrder', id: input.id },
        ],
      }),
      checkoutReceipt: build.query<z.infer<typeof receiptSchema>, OrderOwner>({
        queryFn(input, api, _options, request) {
          const headers = ownerHeaders(api.extra, input.scope, input.id);
          return headers
            ? read(
                request,
                { url: `/api/v1/orders/${input.id}/receipt`, headers },
                receiptSchema,
                (receipt) => receipt.orderId === input.id,
              )
            : { error: denied };
        },
      }),
    }),
  });
