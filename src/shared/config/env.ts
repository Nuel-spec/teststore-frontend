import { z } from 'zod';

export const environmentSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .min(1)
    .refine((value) => {
      if (/^\/(?!\/)[^\s?#\\]*$/.test(value)) return true;
      try {
        const url = new URL(value);
        return (
          ['http:', 'https:'].includes(url.protocol) &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash
        );
      } catch {
        return false;
      }
    }, 'Use a root-relative path or an HTTP(S) URL without query parameters.')
    .default('/'),
});

export const env = environmentSchema.parse(import.meta.env);
export const isDevelopment = import.meta.env.DEV;
