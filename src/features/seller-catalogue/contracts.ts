import { z } from 'zod';

const text = (max: number) =>
  z.string().trim().min(1, 'This field is required.').max(max);
export const versionSchema = z.number().int().min(1).max(4294967294);
export const productInputSchema = z
  .object({
    categoryId: z.uuid('Choose an active category.'),
    name: text(150),
    description: text(5000),
    priceMinor: z.number().int().min(1).max(1_000_000_000_000),
    brand: text(80),
    colour: text(80),
    sizeMetadata: text(80),
    lowStockThreshold: z.number().int().min(0).max(1_000_000_000),
  })
  .strict();
export const productFormSchema = productInputSchema
  .omit({ priceMinor: true })
  .extend({
    price: z
      .string()
      .regex(
        /^\d+(?:\.\d{1,2})?$/,
        'Enter an NGN amount with up to two decimal places.',
      )
      .refine((value) => {
        const minor = toMinor(value);
        return minor >= 1 && minor <= 1_000_000_000_000;
      }, 'Enter an amount from NGN 0.01 to NGN 10,000,000,000.00.'),
  });
export function toMinor(price: string) {
  const [whole = '', fraction = ''] = price.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export const stockInputSchema = z
  .object({
    delta: z
      .number()
      .int()
      .min(-1_000_000_000)
      .max(1_000_000_000)
      .refine((n) => n !== 0, 'Enter a nonzero adjustment.'),
    reasonCode: z.enum(['restock', 'correction', 'damage']),
  })
  .strict();
export const imageSchema = z.object({
  id: z.uuid(),
  alt: z.string().min(1).max(150),
  mime: z.literal('image/webp'),
  byteSize: z
    .number()
    .int()
    .positive()
    .max(5 * 1024 * 1024),
  width: z.number().int().positive().max(2048),
  height: z.number().int().positive().max(2048),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export const sellerProductSchema = productInputSchema
  .extend({
    id: z.uuid(),
    sellerId: z.uuid().nullable(),
    ownerType: z.enum(['seller', 'company']),
    currency: z.literal('NGN'),
    stock: z.number().int().min(0).max(1_000_000_000),
    published: z.boolean(),
    paidUnitsSold: z.number().int().nonnegative().safe(),
    version: z.number().int().min(1).max(4294967295),
  })
  .strip();
export const detailSchema = sellerProductSchema.extend({
  images: z.array(imageSchema).max(8),
});
export const listSchema = z.object({
  items: z.array(sellerProductSchema).max(50),
  nextCursor: z.uuid().nullable(),
});
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductForm = z.infer<typeof productFormSchema>;
export type SellerProduct = z.infer<typeof sellerProductSchema>;
export type SellerProductDetail = z.infer<typeof detailSchema>;
export type ProductImage = z.infer<typeof imageSchema>;
export type StockInput = z.infer<typeof stockInputSchema>;
export type SellerScope = {
  scope: string;
  sellerId: string | null;
  administrator?: boolean;
};
export function imageValidation(file: File | undefined) {
  if (!file || file.size === 0) return 'Choose a nonempty image.';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return 'Choose a JPEG, PNG or WebP image.';
  if (file.size > 5 * 1024 * 1024) return 'Images must be 5 MiB or smaller.';
  return '';
}
