import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';

const capabilitiesSchema = z.object({
  data: z.object({
    sellerId: z.string(),
    canSell: z.boolean(),
    status: z.enum(['pending', 'approved', 'rejected', 'suspended']),
  }),
});
type Capabilities = z.infer<typeof capabilitiesSchema>['data'];

export const sellerAccessApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['SellerCapabilities'] })
  .injectEndpoints({
    endpoints: (build) => ({
      sellerCapabilities: build.query<Capabilities, void>({
        async queryFn(_input, _api, _options, baseQuery) {
          const result = await baseQuery('/api/v1/sellers/me/capabilities');
          if (result.error) return { error: result.error };
          const parsed = capabilitiesSchema.safeParse(result.data);
          return parsed.success
            ? { data: parsed.data.data }
            : {
                error: {
                  status: 'CUSTOM_ERROR',
                  error: 'Unexpected seller access response.',
                },
              };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SellerCapabilities'],
      }),
    }),
  });
