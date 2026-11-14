import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { checkoutCredentials } from '../checkout';
import type { OrderOwner } from '../checkout';
import { progressSchema } from './contracts';
import type { Progress } from './contracts';

export const ordersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    orderProgress: build.query<Progress, OrderOwner>({
      async queryFn(owner, api, _options, request) {
        const token = checkoutCredentials(api.extra)?.guestToken(owner.id);
        if (
          !z.uuid().safeParse(owner.id).success ||
          (owner.scope === 'guest'
            ? !token
            : !(api.extra instanceof BearerCredentials) ||
              !api.extra.accessToken ||
              ['checking', 'forbidden', 'session-unavailable'].includes(
                owner.scope,
              ))
        )
          return {
            error: {
              status: 401,
              data: { error: { code: 'UNAUTHENTICATED' } },
            },
          };
        const result = await request({
          url: `/api/v1/orders/${owner.id}/fulfilment`,
          ...(owner.scope === 'guest'
            ? { headers: { 'X-Order-Token': token } }
            : {}),
        });
        if (result.error)
          return {
            error: {
              status: 'CUSTOM_ERROR',
              error:
                'Order progress is unavailable. Retry or check your account access.',
            },
          };
        const parsed = z
          .object({ data: progressSchema })
          .safeParse(result.data);
        return parsed.success && parsed.data.data.orderId === owner.id
          ? { data: parsed.data.data }
          : {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Unexpected order progress response.',
              },
            };
      },
    }),
  }),
});
