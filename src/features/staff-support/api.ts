import { z } from 'zod';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import { threadSchema, threadsSchema } from '../support/data';
import { threadDecision } from '../admin-content/contracts';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Support outcome unavailable.',
};
const codes: Record<string, string> = {
  FORBIDDEN: 'Support or administrator permission is required.',
  NOT_FOUND: 'This conversation is unavailable.',
  UNAUTHENTICATED: 'Sign in again.',
  INVALID_ASSIGNEE: 'Use a known verified support or administrator ID.',
  STALE_THREAD_VERSION: 'Conversation changed. Refresh and review.',
  THREAD_CLOSED: 'Conversation closed. Refresh and review before sending.',
  RATE_LIMITED: 'Too many attempts. Wait before retrying.',
  IDEMPOTENCY_CONFLICT:
    'The saved message request conflicts with earlier content.',
  INVALID_INPUT: 'Check plain text and assignment fields.',
};
const error = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
export function staffSupportError(e: unknown) {
  const p = error.safeParse(e);
  return (
    (p.success && codes[p.data.data?.error.code ?? '']) ||
    'The outcome could not be confirmed. Refresh and review before another operation.'
  );
}
function safe(e: FetchBaseQueryError): FetchBaseQueryError {
  const p = error.safeParse(e);
  return typeof e.status === 'number'
    ? {
        status: e.status,
        data: {
          error: {
            code:
              p.success && codes[p.data.data?.error.code ?? '']
                ? p.data.data?.error.code
                : 'REQUEST_FAILED',
          },
        },
      }
    : invalid;
}
const auth = (e: unknown) => e instanceof BearerCredentials && !!e.accessToken;
export const staffSupportApi = baseApi
  .enhanceEndpoints({
    addTagTypes: ['SupportThreads', 'SupportThread', 'SupportMessages'],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      queue: build.query<
        z.infer<typeof threadsSchema>,
        { scope: string; after?: string }
      >({
        async queryFn(a, api, _o, request) {
          if (
            !auth(api.extra) ||
            (a.after !== undefined && !z.uuid().safeParse(a.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: '/api/v1/support/threads',
            params: { after: a.after },
          });
          if (r.error) return { error: safe(r.error) };
          const p = z.object({ data: threadsSchema }).safeParse(r.data);
          return p.success &&
            p.data.data.items.every((t, i) =>
              i
                ? t.id > p.data.data.items[i - 1]!.id
                : a.after === undefined || t.id > a.after,
            ) &&
            (p.data.data.nextCursor === null ||
              p.data.data.nextCursor === p.data.data.items.at(-1)?.id)
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['SupportThreads'],
      }),
      thread: build.query<
        z.infer<typeof threadSchema>,
        { scope: string; id: string }
      >({
        async queryFn(a, api, _o, request) {
          if (!auth(api.extra) || !z.uuid().safeParse(a.id).success)
            return { error: invalid };
          const r = await request(`/api/v1/support/threads/${a.id}`);
          if (r.error) return { error: safe(r.error) };
          const p = z.object({ data: threadSchema }).safeParse(r.data);
          return p.success && p.data.data.id === a.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: (_r, _e, a) => [{ type: 'SupportThread', id: a.id }],
      }),
      decide: build.mutation<
        z.infer<typeof threadSchema>,
        { scope: string; id: string; body: z.infer<typeof threadDecision> }
      >({
        async queryFn(a, api, _o, request) {
          if (
            !auth(api.extra) ||
            !z.uuid().safeParse(a.id).success ||
            !threadDecision.safeParse(a.body).success
          )
            return { error: invalid };
          const r = await request({
            url: `/api/v1/support/threads/${a.id}`,
            method: 'PATCH',
            body: a.body,
          });
          if (r.error) return { error: safe(r.error) };
          const p = z.object({ data: threadSchema }).safeParse(r.data);
          return p.success &&
            p.data.data.id === a.id &&
            p.data.data.status === a.body.status &&
            p.data.data.version === a.body.expectedVersion + 1 &&
            (a.body.assignedTo === undefined ||
              p.data.data.assignedTo === a.body.assignedTo)
            ? { data: p.data.data }
            : { error: invalid };
        },
        invalidatesTags: (_r, _e, a) => [
          'SupportThreads',
          { type: 'SupportThread', id: a.id },
          { type: 'SupportMessages', id: a.id },
        ],
      }),
    }),
  });
