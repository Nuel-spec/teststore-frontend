import { z } from 'zod';

const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const version = z.number().int().positive();
const timestamp = z.string().datetime({ precision: undefined });
export const addressSchema = z.object({
  recipient: z.string().trim().min(1, 'Enter the recipient name.').max(100),
  phone: z
    .string()
    .regex(/^\+?[0-9 ()-]{7,24}$/, 'Enter a valid phone number.'),
  line1: z.string().trim().min(1, 'Enter the street address.').max(200),
  line2: z.string().trim().max(200),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80),
  country: z.literal('NG'),
});
export const savedAddressSchema = addressSchema.extend({ id: z.uuid() });
export const optionSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  kind: z.enum(['delivery', 'pickup']),
  name: z.string(),
  city: z.string(),
  address: z.string().nullable(),
  feeMinor: money.nullable(),
  estimate: z.string(),
  active: z.boolean(),
  version,
});
export const optionsSchema = z.object({
  options: z.array(optionSchema),
  currency: z.literal('NGN'),
  quoteLifetimeSeconds: z.number().positive(),
  deliveryFeeBasis: z.literal('once_per_basket'),
  allocationPolicy: z.literal('item_subtotal_largest_remainder'),
  settings: z.object({
    ngnMinorPerUsd: money.nullable(),
    version,
    updatedAt: timestamp,
  }),
});
const lineSchema = z.object({
  productId: z.uuid(),
  name: z.string(),
  sellerId: z.uuid().nullable(),
  quantity: z.number().int().min(1).max(99),
  unitPriceMinor: money,
  lineTotalMinor: money,
  productVersion: version,
});
const fulfilmentSchema = z.object({
  optionId: z.uuid(),
  kind: z.enum(['delivery', 'pickup']),
  name: z.string(),
  city: z.string(),
  estimate: z.string(),
  address: z.union([addressSchema, z.string(), z.null()]),
});
const totals = {
  currency: z.literal('NGN'),
  itemsSubtotalMinor: money,
  deliveryFeeMinor: money,
  totalMinor: money,
};
export const quoteSchema = z.object({
  id: z.uuid(),
  basketId: z.uuid(),
  basketVersion: version,
  ...totals,
  items: z.array(lineSchema).min(1),
  fulfilment: fulfilmentSchema,
  createdAt: timestamp,
  expiresAt: timestamp,
  indicativeUsd: z
    .object({
      currency: z.literal('USD'),
      totalMinor: money,
      ngnMinorPerUsd: money,
      rateUpdatedAt: timestamp,
      indicative: z.literal(true),
    })
    .optional(),
});
export const orderSchema = z.object({
  id: z.uuid(),
  basketId: z.uuid(),
  quoteId: z.uuid(),
  ...totals,
  status: z.enum(['pending_payment', 'paid', 'cancelled', 'failed', 'expired']),
  version,
  paymentMethod: z.literal('online'),
  createdAt: timestamp,
  expiresAt: timestamp,
  fulfilment: fulfilmentSchema,
  quoteSnapshot: quoteSchema,
});
export const createdOrderSchema = orderSchema.extend({
  orderToken: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/)
    .optional(),
});
export const paymentSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  reference: z.string().regex(/^[A-Za-z0-9.=-]{8,80}$/),
  provider: z.enum(['fake', 'paystack_test', 'paystack_live']),
  status: z.enum(['initializing', 'pending', 'paid', 'review']),
  authorizationUrl: z.string().nullable(),
  reviewReason: z.string().nullable(),
  currency: z.literal('NGN'),
  amountMinor: money,
});
export const receiptSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  reference: z.string(),
  provider: z.enum(['fake', 'paystack_test', 'paystack_live']),
  ...totals,
  paidAt: timestamp,
  suborders: z.array(
    z.object({
      id: z.uuid(),
      sellerId: z.uuid().nullable(),
      itemsSubtotalMinor: money,
      deliveryFeeMinor: money,
      commissionBps: z.number().int().nonnegative(),
      commissionMinor: money,
      items: z.array(lineSchema),
    }),
  ),
});
export type Address = z.infer<typeof addressSchema>;
export type DeliveryOption = z.infer<typeof optionSchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type Order = z.infer<typeof orderSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type QuoteInput = {
  scope: string;
  key: string;
  basketId: string;
  expectedVersion: number;
  optionId: string;
  address?: Address;
};
export type OrderInput = {
  scope: string;
  key: string;
  basketId: string;
  quoteId: string;
};
export type OrderOwner = { scope: string; id: string };
