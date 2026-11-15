import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { categorySchema, pageSchema, mediaSchema } from './contracts';
import type { CatalogueQuery } from './contracts';

export const catalogueApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['PublicCatalogue', 'Categories'] })
  .injectEndpoints({
    endpoints: (build) => ({
      categories: build.query<z.infer<typeof categorySchema>[], void>({
        providesTags: ['Categories'],
        query: () => '/api/v1/categories',
        transformResponse: (response: unknown) =>
          z.object({ data: z.array(categorySchema) }).parse(response).data,
      }),
      products: build.query<z.infer<typeof pageSchema>, CatalogueQuery>({
        providesTags: ['PublicCatalogue'],
        query: (params) => ({ url: '/api/v1/products', params }),
        transformResponse: (response: unknown) =>
          z.object({ data: pageSchema }).parse(response).data,
      }),
      productMedia: build.query<z.infer<typeof mediaSchema>['images'], string>({
        providesTags: ['PublicCatalogue'],
        query: (id) => `/api/v1/products/${id}`,
        transformResponse: (response: unknown) =>
          z.object({ data: mediaSchema }).parse(response).data.images,
      }),
    }),
  });
