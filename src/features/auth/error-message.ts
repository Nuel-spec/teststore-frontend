import { z } from 'zod';

const apiError = z.object({
  status: z.union([z.string(), z.number()]),
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const messages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  EMAIL_UNVERIFIED:
    'Verify your email before signing in. You can request another verification email below.',
  EMAIL_EXISTS:
    'An account already uses this email. Sign in or recover your password.',
  INVALID_TOKEN:
    'This token is invalid, expired, or already used. Request a new email.',
  INVALID_INPUT: 'Check your details and try again.',
  RATE_LIMITED: 'Too many attempts. Wait 15 minutes before trying again.',
  UNAUTHENTICATED: 'Your session has ended. Please sign in again.',
};
export function authErrorMessage(error: unknown) {
  const result = apiError.safeParse(error);
  if (result.success) {
    const code = result.data.data?.error.code;
    if (code && messages[code]) return messages[code];
    if (
      result.data.status === 'FETCH_ERROR' ||
      result.data.status === 'TIMEOUT_ERROR'
    )
      return 'Could not reach the server. Check your connection and try again.';
  }
  return 'We could not complete your request. Please try again.';
}
