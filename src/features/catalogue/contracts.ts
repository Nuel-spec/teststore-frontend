import { z } from 'zod';

export const categorySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  version: z.number().int().positive(),
});
export const productSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  description: z.string(),
  priceMinor: z.number().int().min(1).max(1_000_000_000_000),
  currency: z.literal('NGN'),
  brand: z.string(),
  colour: z.string(),
  sizeMetadata: z.string(),
  stock: z.number().int().nonnegative(),
  ownerType: z.enum(['seller', 'company']),
});
export const pageSchema = z.object({
  items: z.array(productSchema),
  page: z.number().int().positive(),
  limit: z.number().int().min(1).max(50),
  hasMore: z.boolean(),
});
export const mediaSchema = z.object({
  images: z.array(z.object({ id: z.uuid(), alt: z.string() })),
});
export const catalogueQuerySchema = z
  .object({
    categoryId: z.uuid().optional(),
    search: z.string().trim().min(1).max(100).optional(),
    brand: z.string().trim().min(1).max(80).optional(),
    colour: z.string().trim().min(1).max(80).optional(),
    size: z.string().trim().min(1).max(80).optional(),
    minPrice: z.coerce.number().int().min(0).max(1_000_000_000_000).optional(),
    maxPrice: z.coerce.number().int().min(0).max(1_000_000_000_000).optional(),
    sort: z
      .enum(['newest', 'price_asc', 'price_desc', 'popularity'])
      .default('newest'),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (value) =>
      value.minPrice === undefined ||
      value.maxPrice === undefined ||
      value.minPrice <= value.maxPrice,
    'Minimum price must not exceed maximum price.',
  );
export type Category = z.infer<typeof categorySchema>;
export type Product = z.infer<typeof productSchema>;
export type CatalogueQuery = z.infer<typeof catalogueQuerySchema>;

export function readQuery(params: URLSearchParams) {
  const input: Record<string, string> = {};
  for (const key of [
    'categoryId',
    'search',
    'brand',
    'colour',
    'size',
    'minPrice',
    'maxPrice',
    'sort',
    'page',
    'limit',
  ]) {
    const value = params.get(key);
    if (value !== null) input[key] = value;
  }
  return catalogueQuerySchema.safeParse(input);
}
export function displayPrice(minor: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
  }).format(minor / 100);
}
