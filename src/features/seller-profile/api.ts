import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { sellerProfileSchema } from './contracts';
import type { SellerApplication, SellerProfile } from './contracts';

const messages: Record<string, string> = {
  SELLER_EXISTS:
    'An application already exists. Refresh your application to review its current status.',
  FORBIDDEN: 'A verified customer or seller account is required to apply.',
  UNAUTHENTICATED: 'Your session ended. Sign in again to continue.',
  RATE_LIMITED: 'Too many applications. Wait 15 minutes before trying again.',
  INVALID_INPUT: 'Check the application details before submitting.',
};
const errorSchema = z.object({
  status: z.union([z.number(), z.string()]),
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
export function sellerProfileError(value: unknown) {
  const parsed = errorSchema.safeParse(value);
  return (
    (parsed.success && messages[parsed.data.data?.error.code ?? '']) ||
    'The result could not be confirmed. Refresh your application before taking another action.'
  );
}
const invalid = {
  status: 'CUSTOM_ERROR' as const,
  error: 'Unexpected seller profile response.',
};
export const sellerProfileApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['SellerProfile', 'SellerCapabilities'] })
  .injectEndpoints({
    endpoints: (build) => ({
      mySellerProfile: build.query<SellerProfile | null, string>({
        async queryFn(scope, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken
          )
            return { error: invalid };
          const result = await request('/api/v1/sellers/me');
          if (result.error?.status === 404) return { data: null };
          if (result.error)
            return {
              error: {
                status: 'CUSTOM_ERROR',
                error: 'Seller profile could not be loaded.',
              },
            };
          const parsed = z
            .object({ data: sellerProfileSchema })
            .safeParse(result.data);
          return parsed.success && parsed.data.data.userId === scope
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        providesTags: ['SellerProfile'],
      }),
      applyForSeller: build.mutation<
        SellerProfile,
        { scope: string; application: SellerApplication }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken
          )
            return { error: invalid };
          const result = await request({
            url: '/api/v1/sellers',
            method: 'POST',
            body: input.application,
          });
          if (result.error) {
            const parsed = errorSchema.safeParse(result.error),
              code = parsed.success ? parsed.data.data?.error.code : undefined;
            return {
              error:
                typeof result.error.status === 'number'
                  ? {
                      status: result.error.status,
                      data: {
                        error: {
                          code:
                            code && messages[code] ? code : 'REQUEST_FAILED',
                        },
                      },
                    }
                  : invalid,
            };
          }
          const parsed = z
            .object({ data: sellerProfileSchema })
            .safeParse(result.data);
          return parsed.success && parsed.data.data.userId === input.scope
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerProfile', 'SellerCapabilities'],
      }),
    }),
  });
