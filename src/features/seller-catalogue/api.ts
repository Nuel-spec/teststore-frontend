import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  detailSchema,
  imageSchema,
  listSchema,
  sellerProductSchema,
} from './contracts';
import type { ProductInput, SellerScope, StockInput } from './contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

const messages: Record<string, string> = {
  INVALID_INPUT: 'Check all product fields and try again.',
  PRODUCT_NOT_ELIGIBLE:
    'The category must be active and the seller approved before publication.',
  PRODUCT_IMAGE_REQUIRED: 'Add at least one product image before publishing.',
  INVALID_CATEGORY: 'Choose a currently active category.',
  SELLER_NOT_APPROVED:
    'Seller approval is required. Your access may have changed.',
  FORBIDDEN: 'This action is not permitted for your account.',
  UNAUTHENTICATED: 'Your session ended. Sign in again.',
  NOT_FOUND: 'This product or image is unavailable to your account.',
  STALE_PRODUCT_VERSION:
    'This product changed elsewhere. Refresh and review before making another change.',
  IDEMPOTENCY_CONFLICT:
    'This request conflicts with an earlier operation. Refresh and review the product.',
  STOCK_OUT_OF_RANGE:
    'The adjustment exceeds available stock or the stock limit.',
  VERSION_EXHAUSTED:
    'This product cannot accept another version. Contact support.',
  INVALID_IMAGE:
    'The server could not validate this image. Use a single-frame JPEG, PNG or WebP under 16 million pixels.',
  UNSUPPORTED_IMAGE_TYPE: 'Choose a JPEG, PNG or WebP image.',
  BODY_TOO_LARGE: 'Images must be 5 MiB or smaller.',
  IMAGE_TOO_LARGE: 'Images must be 5 MiB or smaller.',
  IMAGE_LIMIT_REACHED: 'A product can have at most eight images.',
  IMAGE_IN_USE: 'This image is in use and cannot be removed.',
  RATE_LIMITED: 'Too many changes. Wait 15 minutes before trying again.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
export function catalogueError(error: unknown) {
  const parsed = errorSchema.safeParse(error);
  return (
    (parsed.success && messages[parsed.data.data?.error.code ?? '']) ||
    'The result could not be confirmed. Review current product data before making another change.'
  );
}
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Seller catalogue response could not be confirmed.',
};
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
const envelope = <T extends z.ZodType>(schema: T, value: unknown) =>
  z.object({ data: schema }).safeParse(value);
const root = (input: SellerScope) =>
  input.administrator ? '/api/v1/admin/products' : '/api/v1/seller/products';
function owned(
  input: SellerScope,
  product: { sellerId: string | null; ownerType: string },
) {
  return (
    product.ownerType === (product.sellerId === null ? 'company' : 'seller') &&
    (input.administrator === true ||
      (input.sellerId !== null && product.sellerId === input.sellerId))
  );
}
type Owned = SellerScope & { id: string };

export const sellerCatalogueApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['SellerProducts', 'PublicCatalogue'] })
  .injectEndpoints({
    endpoints: (build) => ({
      publishProduct: build.mutation<
        { id: string; published: boolean; version: number },
        Owned & { body: { published: boolean; expectedVersion: number } }
      >({
        async queryFn(input, _api, _options, request) {
          if (!input.administrator) return { error: invalid };
          const r = await request({
            url: `/api/v1/admin/products/${input.id}/publication`,
            method: 'PATCH',
            body: input.body,
          });
          if (r.error) return { error: safeError(r.error) };
          const p = envelope(
            z.object({
              id: z.literal(input.id),
              published: z.literal(input.body.published),
              version: z.literal(input.body.expectedVersion + 1),
            }),
            r.data,
          );
          return p.success ? { data: p.data.data } : { error: invalid };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      sellerProducts: build.query<
        z.infer<typeof listSchema>,
        SellerScope & { after?: string; lowStock: boolean }
      >({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken
          )
            return { error: invalid };
          const result = await request({
            url: root(input),
            params: { after: input.after, lowStock: input.lowStock },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(listSchema, result.data);
          return parsed.success &&
            parsed.data.data.items.every((p) => owned(input, p)) &&
            (parsed.data.data.nextCursor === null ||
              (parsed.data.data.nextCursor !== input.after &&
                parsed.data.data.nextCursor ===
                  parsed.data.data.items.at(-1)?.id))
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        providesTags: ['SellerProducts'],
        keepUnusedDataFor: 0,
      }),
      sellerProduct: build.query<z.infer<typeof detailSchema>, Owned>({
        async queryFn(input, api, _options, request) {
          if (
            !(api.extra instanceof BearerCredentials) ||
            !api.extra.accessToken
          )
            return { error: invalid };
          const result = await request(`${root(input)}/${input.id}`);
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(detailSchema, result.data);
          return parsed.success &&
            parsed.data.data.id === input.id &&
            owned(input, parsed.data.data)
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        providesTags: ['SellerProducts'],
        keepUnusedDataFor: 0,
      }),
      createSellerProduct: build.mutation<
        z.infer<typeof sellerProductSchema>,
        SellerScope & { body: ProductInput; key: string }
      >({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: root(input),
            method: 'POST',
            body: input.body,
            headers: { 'Idempotency-Key': input.key },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(sellerProductSchema, result.data);
          return parsed.success &&
            owned(input, parsed.data.data) &&
            (!input.administrator || parsed.data.data.sellerId === null)
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      updateSellerProduct: build.mutation<
        z.infer<typeof sellerProductSchema>,
        Owned & { body: ProductInput & { expectedVersion: number } }
      >({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: `${root(input)}/${input.id}`,
            method: 'PUT',
            body: input.body,
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(sellerProductSchema, result.data);
          return parsed.success &&
            parsed.data.data.id === input.id &&
            owned(input, parsed.data.data)
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      adjustSellerStock: build.mutation<
        { productId: string; stock: number; version: number },
        Owned & { body: StockInput & { expectedVersion: number }; key: string }
      >({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: `${root(input)}/${input.id}/stock`,
            method: 'PATCH',
            body: input.body,
            headers: { 'Idempotency-Key': input.key },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(
            z.object({
              productId: z.literal(input.id),
              stock: z.number().int().min(0).max(1_000_000_000),
              version: z.number().int().positive().max(4294967295),
            }),
            result.data,
          );
          return parsed.success
            ? { data: parsed.data.data }
            : { error: invalid };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      uploadSellerImage: build.mutation<
        { id: string; version: number },
        Owned & { file: File; alt: string; expectedVersion: number }
      >({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: `${root(input)}/${input.id}/images`,
            method: 'POST',
            params: { alt: input.alt, expectedVersion: input.expectedVersion },
            body: input.file,
            headers: { 'Content-Type': input.file.type },
          });
          if (result.error) return { error: safeError(result.error) };
          const parsed = envelope(
            imageSchema.omit({ contentHash: true }).extend({
              productId: z.literal(input.id),
              version: z.number().int().positive().max(4294967295),
            }),
            result.data,
          );
          return parsed.success
            ? {
                data: {
                  id: parsed.data.data.id,
                  version: parsed.data.data.version,
                },
              }
            : { error: invalid };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      removeSellerImage: build.mutation<
        null,
        Owned & { imageId: string; expectedVersion: number }
      >({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: `${root(input)}/${input.id}/images/${input.imageId}`,
            method: 'DELETE',
            body: { expectedVersion: input.expectedVersion },
          });
          return result.error
            ? { error: safeError(result.error) }
            : { data: null };
        },
        invalidatesTags: ['SellerProducts', 'PublicCatalogue'],
      }),
      sellerImage: build.query<string, Owned & { imageId: string }>({
        async queryFn(input, _api, _options, request) {
          const result = await request({
            url: `${root(input)}/${input.id}/images/${input.imageId}`,
            responseHandler: (response) =>
              response.ok ? response.blob() : response.json(),
          });
          if (result.error) return { error: safeError(result.error) };
          return result.data instanceof Blob &&
            result.data.type === 'image/webp' &&
            result.data.size > 0 &&
            result.data.size <= 5 * 1024 * 1024
            ? { data: URL.createObjectURL(result.data) }
            : { error: invalid };
        },
        async onCacheEntryAdded(
          _input,
          { cacheDataLoaded, cacheEntryRemoved },
        ) {
          try {
            const { data } = await cacheDataLoaded;
            await cacheEntryRemoved;
            URL.revokeObjectURL(data);
          } catch {
            /* Removed before loading. */
          }
        },
        keepUnusedDataFor: 0,
      }),
    }),
  });
