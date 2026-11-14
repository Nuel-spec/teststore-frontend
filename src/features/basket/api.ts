import { z } from 'zod';
import type { FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { basketCredentials } from './credentials';
import type { BasketCredentials, IdentityResult } from './credentials';
import {
  basketSchema,
  createdIdentitySchema,
  identitySchema,
} from './contracts';
import type { Basket, ItemChange, ItemRemoval } from './contracts';
import { sanitizedBasketError } from './errors';

const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Unexpected basket response.',
};
const unauthenticated: FetchBaseQueryError = {
  status: 401,
  data: { error: { code: 'UNAUTHENTICATED' } },
};
type Request = (
  args: string | FetchArgs,
) => Promise<{ data?: unknown; error?: FetchBaseQueryError }>;

async function identity(
  scope: string,
  vault: BasketCredentials,
  request: Request,
  extra: unknown,
): Promise<IdentityResult> {
  return vault.createOnce(scope, async () => {
    const revision = vault.revision;
    if (
      ['forbidden', 'checking', 'session-unavailable'].includes(scope) ||
      (scope === 'guest' &&
        extra instanceof BearerCredentials &&
        extra.accessToken)
    )
      return { error: { status: 403, data: { error: { code: 'FORBIDDEN' } } } };
    const response = await request({
      url: '/api/v1/baskets',
      method: 'POST',
      body: {},
    });
    if (response.error) return { error: sanitizedBasketError(response.error) };
    const parsed = z
      .object({ data: createdIdentitySchema })
      .safeParse(response.data);
    if (
      !parsed.success ||
      parsed.data.data.ownerType !== (scope === 'guest' ? 'guest' : 'customer')
    )
      return { error: invalid };
    const data = parsed.data.data;
    if (scope === 'guest') {
      if (!data.guestToken) return { error: invalid };
      vault.installGuest(data.id, data.guestToken);
    } else {
      if (revision !== vault.revision) return { error: unauthenticated };
      vault.installCustomer(scope, data.id);
    }
    if (revision !== vault.revision) return { error: unauthenticated };
    return { data: { id: data.id, ownerType: data.ownerType } };
  });
}
function headers(scope: string, vault: BasketCredentials) {
  return scope === 'guest'
    ? { 'X-Guest-Token': vault.guestIdentity()?.token ?? '' }
    : undefined;
}

function receiptMatches(value: unknown, id: string, scope: string) {
  const parsed = z.object({ data: identitySchema }).safeParse(value);
  return (
    parsed.success &&
    parsed.data.data.id === id &&
    parsed.data.data.ownerType === (scope === 'guest' ? 'guest' : 'customer')
  );
}

export const basketApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['Basket'] })
  .injectEndpoints({
    endpoints: (build) => ({
      createBasket: build.mutation<
        { id: string; ownerType: 'guest' | 'customer' },
        string
      >({
        async queryFn(scope, api, _options, request) {
          const vault = basketCredentials(api.extra);
          return vault
            ? identity(scope, vault, request, api.extra)
            : { error: invalid };
        },
        invalidatesTags: (_result, _error, scope) => [
          { type: 'Basket', id: scope },
        ],
      }),
      basket: build.query<Basket | null, string>({
        async queryFn(scope, api, _options, request) {
          const vault = basketCredentials(api.extra);
          if (!vault) return { error: invalid };
          if (['forbidden', 'checking', 'session-unavailable'].includes(scope))
            return {
              error: { status: 403, data: { error: { code: 'FORBIDDEN' } } },
            };
          if (scope === 'guest' && !vault.getId(scope)) return { data: null };
          const owner = await identity(scope, vault, request, api.extra);
          if (owner.error) return { error: owner.error };
          const response = await request({
            url: `/api/v1/baskets/${owner.data.id}`,
            headers: headers(scope, vault),
          });
          if (response.error)
            return { error: sanitizedBasketError(response.error) };
          const parsed = z
            .object({ data: basketSchema })
            .safeParse(response.data);
          return parsed.success &&
            parsed.data.data.id === owner.data.id &&
            parsed.data.data.ownerType === owner.data.ownerType
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        providesTags: (_result, _error, scope) => [
          { type: 'Basket', id: scope },
        ],
      }),
      setItem: build.mutation<null, ItemChange>({
        async queryFn(input, api, _options, request) {
          const vault = basketCredentials(api.extra);
          if (!vault || vault.getId(input.scope) !== input.basketId)
            return { error: unauthenticated };
          const {
            basketId,
            productId,
            quantity,
            expectedVersion,
            expectedPriceMinor,
          } = input;
          const response = await request({
            url: '/api/v1/baskets/items',
            method: 'POST',
            headers: {
              ...headers(input.scope, vault),
              'Idempotency-Key': input.key,
            },
            body: {
              basketId,
              productId,
              quantity,
              expectedVersion,
              expectedPriceMinor,
            },
          });
          if (response.error)
            return { error: sanitizedBasketError(response.error) };
          return receiptMatches(response.data, input.basketId, input.scope)
            ? { data: null }
            : { error: invalid };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'Basket', id: input.scope },
        ],
      }),
      removeItem: build.mutation<null, ItemRemoval>({
        async queryFn(input, api, _options, request) {
          const vault = basketCredentials(api.extra);
          if (!vault || vault.getId(input.scope) !== input.basketId)
            return { error: unauthenticated };
          const response = await request({
            url: `/api/v1/baskets/${input.basketId}/items/${input.productId}`,
            method: 'DELETE',
            headers: {
              ...headers(input.scope, vault),
              'Idempotency-Key': input.key,
            },
            body: { expectedVersion: input.expectedVersion },
          });
          if (response.error)
            return { error: sanitizedBasketError(response.error) };
          return receiptMatches(response.data, input.basketId, input.scope)
            ? { data: null }
            : { error: invalid };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'Basket', id: input.scope },
        ],
      }),
      mergeGuest: build.mutation<
        null,
        {
          scope: string;
          basketId: string;
          expectedVersion: number;
          expectedGuestVersion: number;
          key: string;
        }
      >({
        async queryFn(input, api, _options, request) {
          const vault = basketCredentials(api.extra),
            guest = vault?.guestIdentity();
          if (
            !vault ||
            !guest ||
            input.scope === 'guest' ||
            vault.getId(input.scope) !== input.basketId
          )
            return { error: unauthenticated };
          const response = await request({
            url: '/api/v1/baskets/merge',
            method: 'POST',
            headers: { 'Idempotency-Key': input.key },
            body: {
              basketId: input.basketId,
              expectedVersion: input.expectedVersion,
              guestBasketId: guest.id,
              guestToken: guest.token,
              expectedGuestVersion: input.expectedGuestVersion,
            },
          });
          if (response.error)
            return { error: sanitizedBasketError(response.error) };
          if (!receiptMatches(response.data, input.basketId, input.scope))
            return { error: invalid };
          vault.clearGuest();
          return { data: null };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'Basket', id: input.scope },
          { type: 'Basket', id: 'guest' },
        ],
      }),
    }),
  });
