import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254)
  .regex(/^[\x21-\x7e]+$/, 'Use an ASCII email address.');
export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(128, 'Use at most 128 characters.');
export const tokenSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_-]{43}$/,
    'Enter the 43-character token from your email.',
  );
export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export const signupSchema = loginSchema.extend({
  name: z.string().trim().min(1, 'Enter your full name.').max(100),
});
export const emailBodySchema = z.object({ email: emailSchema });
export const resetSchema = z.object({
  token: tokenSchema,
  password: passwordSchema,
});
export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum([
    'customer',
    'seller',
    'administrator',
    'operations',
    'finance',
    'support',
  ]),
  verified: z.boolean(),
});
export const tokenResponseSchema = z.object({
  data: z.object({
    accessToken: tokenSchema,
    refreshToken: tokenSchema,
    tokenType: z.literal('Bearer'),
    expiresIn: z.number().positive(),
  }),
});
export type User = z.infer<typeof userSchema>;
export const acceptedResponseSchema = z.object({
  data: z.object({ status: z.literal('accepted') }),
});
export type LoginInput = z.infer<typeof loginSchema>;
