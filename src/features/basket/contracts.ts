import { z } from 'zod';

export const identitySchema = z.object({
  id: z.uuid(),
  ownerType: z.enum(['guest', 'customer']),
  version: z.number().int().min(1).max(4294967295),
  currency: z.literal('NGN'),
});
export const createdIdentitySchema = identitySchema.extend({
  guestToken: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
});
export const basketItemSchema = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1).max(99),
  acknowledgedPriceMinor: z.number().int().positive().max(1_000_000_000_000),
  currentPriceMinor: z
    .number()
    .int()
    .positive()
    .max(1_000_000_000_000)
    .nullable(),
  name: z.string().nullable(),
  available: z.boolean(),
  priceChanged: z.boolean(),
});
export const basketSchema = identitySchema.extend({
  items: z.array(basketItemSchema).max(50),
  itemsSubtotalMinor: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable(),
  canQuote: z.boolean(),
});
export type Basket = z.infer<typeof basketSchema>;
export type BasketItem = z.infer<typeof basketItemSchema>;
export type Identity = z.infer<typeof identitySchema>;
export type ItemChange = {
  scope: string;
  basketId: string;
  productId: string;
  quantity: number;
  expectedVersion: number;
  expectedPriceMinor: number;
  key: string;
};
export type ItemRemoval = {
  scope: string;
  basketId: string;
  productId: string;
  expectedVersion: number;
  key: string;
};
