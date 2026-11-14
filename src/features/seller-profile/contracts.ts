import { z } from 'zod';
const common = {
  displayName: z.string().trim().min(1, 'Enter a store display name.').max(100),
  phone: z
    .string()
    .regex(/^\+?[0-9 ()-]{7,24}$/, 'Enter a valid phone number.'),
};
export const applicationSchema = z.discriminatedUnion('sellerType', [
  z.object({ ...common, sellerType: z.literal('individual') }).strict(),
  z
    .object({
      ...common,
      sellerType: z.literal('business'),
      businessName: z
        .string()
        .trim()
        .min(1, 'Enter the business name.')
        .max(150),
    })
    .strict(),
]);
export const sellerProfileSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  sellerType: z.enum(['individual', 'business']),
  displayName: z.string(),
  businessName: z.string().nullable(),
  phone: z.string(),
  status: z.enum(['pending', 'approved', 'rejected', 'suspended']),
  identityStatus: z.literal('not_started'),
  version: z.number().int().positive(),
});
export type SellerApplication = z.infer<typeof applicationSchema>;
export type SellerProfile = z.infer<typeof sellerProfileSchema>;
