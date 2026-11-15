import { z } from 'zod';
import {
  productInputSchema,
  stockInputSchema,
} from '../features/seller-catalogue/contracts';
import type { SellerProductDetail } from '../features/seller-catalogue/contracts';
import { mockProduct } from './catalogue-fixtures';
import { sellerProfile } from './seller-profile-fixtures';

export const sellerProduct: SellerProductDetail = {
  ...mockProduct,
  currency: 'NGN',
  ownerType: 'seller',
  sellerId: sellerProfile.id,
  lowStockThreshold: 2,
  published: true,
  paidUnitsSold: 0,
  version: 1,
  images: [],
};
export const syntheticImage = {
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  alt: 'Synthetic product image',
  mime: 'image/webp' as const,
  byteSize: 44,
  width: 1,
  height: 1,
  contentHash: 'a'.repeat(64),
};
// Single-pixel synthetic WebP, never downloaded or fetched from a remote host.
export const imageBase64 =
  'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
export class SellerCatalogueFixture {
  products: SellerProductDetail[] = [structuredClone(sellerProduct)];
  approved = true;
  nextCursor: string | null = null;
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  created = new Map<
    string,
    { fingerprint: string; product: SellerProductDetail }
  >();
  adjustments = new Map<
    string,
    {
      fingerprint: string;
      result: { productId: string; stock: number; version: number };
    }
  >();
  loseNext: 'create' | 'stock' | 'upload' | null = null;
  handle(method: string, url: string, headers: Headers, body: unknown) {
    this.requests.push({ method, url, headers, body });
    const path = new URL(url).pathname,
      query = new URL(url).searchParams;
    const fail = (code: string, status = 409) => ({
      status,
      json: { error: { code } },
    });
    const ok = (data: unknown, status = 200) => ({ status, json: { data } });
    const response = (operation: string, data: unknown, status = 200) => {
      if (this.loseNext === operation) {
        this.loseNext = null;
        return fail('INTERNAL_ERROR', 503);
      }
      return ok(data, status);
    };
    if (!headers.has('authorization')) return fail('UNAUTHENTICATED', 401);
    if (!this.approved) return fail('SELLER_NOT_APPROVED', 403);
    const root = '/api/v1/seller/products';
    if (path === root && method === 'GET') {
      const after = query.get('after');
      const items = this.products.filter(
        (p) =>
          (!after || p.id > after) &&
          (query.get('lowStock') !== 'true' || p.stock <= p.lowStockThreshold),
      );
      return ok({
        items: items.map((p) => structuredClone(p)),
        nextCursor: after ? null : this.nextCursor,
      });
    }
    if (path === root && method === 'POST') {
      const parsed = productInputSchema.safeParse(body),
        key = headers.get('Idempotency-Key');
      if (!parsed.success || !key) return fail('INVALID_INPUT', 400);
      const fingerprint = JSON.stringify(parsed.data),
        prior = this.created.get(key);
      if (prior)
        return prior.fingerprint === fingerprint
          ? ok(prior.product, 201)
          : fail('IDEMPOTENCY_CONFLICT');
      const product: SellerProductDetail = {
        ...sellerProduct,
        ...parsed.data,
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        stock: 0,
        published: false,
        version: 1,
        images: [],
      };
      this.products.push(product);
      this.created.set(key, { fingerprint, product: structuredClone(product) });
      return response('create', structuredClone(product), 201);
    }
    const [, suffix = ''] = path.split(root + '/'),
      [id, operation, imageId] = suffix.split('/');
    const product = this.products.find((p) => p.id === id);
    if (!product) return fail('NOT_FOUND', 404);
    if (!operation && method === 'GET') return ok(structuredClone(product));
    if (operation === 'stock' && method === 'PATCH') {
      const parsed = stockInputSchema
          .extend({ expectedVersion: z.number() })
          .safeParse(body),
        key = headers.get('Idempotency-Key');
      if (!parsed.success || !key) return fail('INVALID_INPUT', 400);
      const fingerprint = JSON.stringify(body),
        prior = this.adjustments.get(`${id}:${key}`);
      if (prior)
        return prior.fingerprint === fingerprint
          ? ok(prior.result)
          : fail('IDEMPOTENCY_CONFLICT');
      if (product.version !== parsed.data.expectedVersion)
        return fail('STALE_PRODUCT_VERSION');
      const stock = product.stock + parsed.data.delta;
      if (stock < 0 || stock > 1_000_000_000) return fail('STOCK_OUT_OF_RANGE');
      product.stock = stock;
      product.version++;
      const result = { productId: product.id, stock, version: product.version };
      this.adjustments.set(`${id}:${key}`, { fingerprint, result });
      return response('stock', result);
    }
    if (!operation && method === 'PUT') {
      const parsed = productInputSchema
        .extend({ expectedVersion: z.number() })
        .safeParse(body);
      if (!parsed.success) return fail('INVALID_INPUT', 400);
      if (product.version !== parsed.data.expectedVersion)
        return fail('STALE_PRODUCT_VERSION');
      const { expectedVersion, ...input } = parsed.data;
      Object.assign(product, input, {
        published: false,
        version: expectedVersion + 1,
      });
      return ok(structuredClone(product));
    }
    if (operation === 'images' && method === 'POST') {
      if (product.version !== Number(query.get('expectedVersion')))
        return fail('STALE_PRODUCT_VERSION');
      if (product.images.length >= 8) return fail('IMAGE_LIMIT_REACHED');
      const image = { ...syntheticImage, alt: query.get('alt') ?? '' };
      product.images.push(image);
      product.version++;
      product.published = false;
      return response(
        'upload',
        { ...image, productId: id, version: product.version },
        201,
      );
    }
    if (operation === 'images' && imageId && method === 'DELETE') {
      if (
        z
          .object({ expectedVersion: z.literal(product.version) })
          .safeParse(body).success === false
      )
        return fail('STALE_PRODUCT_VERSION');
      product.images = product.images.filter((image) => image.id !== imageId);
      product.version++;
      product.published = false;
      return { status: 204, json: undefined };
    }
    return fail('NOT_FOUND', 404);
  }
}
