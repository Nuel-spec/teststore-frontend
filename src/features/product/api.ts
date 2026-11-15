import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { productSchema, mediaSchema } from '../catalogue/contracts';

export const detailSchema = productSchema.extend({
  images: mediaSchema.shape.images,
});
export type ProductDetail = z.infer<typeof detailSchema>;
export const productApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['PublicCatalogue'] })
  .injectEndpoints({
    endpoints: (build) => ({
      productDetail: build.query<ProductDetail, string>({
        providesTags: ['PublicCatalogue'],
        async queryFn(id, _api, _options, request) {
          const result = await request(`/api/v1/products/${id}`);
          if (result.error) return { error: result.error };
          const parsed = z
            .object({ data: detailSchema })
            .safeParse(result.data);
          return parsed.success && parsed.data.data.id === id
            ? { data: parsed.data.data }
            : {
                error: {
                  status: 'CUSTOM_ERROR',
                  error: 'Unexpected product response.',
                },
              };
        },
      }),
    }),
  });
