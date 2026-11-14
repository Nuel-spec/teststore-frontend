import { z } from 'zod';
import type { FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  threadSchema,
  threadsSchema,
  historySchema,
  messageSchema,
} from './contracts';
import type { Thread, Message, ThreadOwner } from './contracts';

const messages: Record<string, string> = {
  THREAD_CLOSED:
    'This conversation is closed. Refresh it and reopen before sending a new message.',
  STALE_THREAD_VERSION:
    'The conversation changed. Refresh it before reopening.',
  IDEMPOTENCY_CONFLICT:
    'This request conflicts with an earlier attempt. Refresh the conversation before trying a new message.',
  RATE_LIMITED: 'Too many attempts. Wait 15 minutes before trying again.',
  NOT_FOUND: 'This conversation is not available to your account.',
  UNAUTHENTICATED: 'Your session ended. Sign in again to access support.',
  FORBIDDEN: 'This account does not have customer messaging access.',
  INVALID_INPUT:
    'Check the text before submitting. Messages must be plain text.',
};
const errorCode = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }),
});
export function supportError(error: unknown) {
  const parsed = errorCode.safeParse(error);
  return (
    (parsed.success && messages[parsed.data.data.error.code]) ||
    'The result could not be confirmed. Check your connection and retry the same request.'
  );
}
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Unexpected support response.',
};
const denied: FetchBaseQueryError = {
  status: 401,
  data: { error: { code: 'UNAUTHENTICATED' } },
};
function allowed(extra: unknown, scope: string) {
  return (
    extra instanceof BearerCredentials &&
    Boolean(extra.accessToken) &&
    z.uuid().safeParse(scope).success
  );
}
type Request = (
  input: string | FetchArgs,
) => Promise<{ data?: unknown; error?: FetchBaseQueryError }>;
async function read<T>(
  request: Request,
  input: string | FetchArgs,
  schema: z.ZodType<T>,
  matches: (value: T) => boolean,
) {
  const result = await request(input);
  if (result.error) {
    const parsed = errorCode.safeParse(result.error);
    return {
      error:
        typeof result.error.status === 'number'
          ? {
              status: result.error.status,
              data: {
                error: {
                  code:
                    parsed.success && messages[parsed.data.data.error.code]
                      ? parsed.data.data.error.code
                      : 'REQUEST_FAILED',
                },
              },
            }
          : invalid,
    };
  }
  const parsed = z.object({ data: schema }).safeParse(result.data);
  return parsed.success && matches(parsed.data.data)
    ? { data: parsed.data.data }
    : { error: invalid };
}
export const supportApi = baseApi
  .enhanceEndpoints({
    addTagTypes: ['SupportThreads', 'SupportThread', 'SupportMessages'],
  })
  .injectEndpoints({
    endpoints: (build) => ({
      supportThreads: build.infiniteQuery<
        z.infer<typeof threadsSchema>,
        string,
        string
      >({
        infiniteQueryOptions: {
          initialPageParam: '',
          getNextPageParam: (page) => page.nextCursor ?? undefined,
        },
        queryFn({ queryArg: scope, pageParam }, api, _options, request) {
          if (!allowed(api.extra, scope)) return { error: denied };
          return read(
            request,
            `/api/v1/support/threads${pageParam ? `?after=${pageParam}` : ''}`,
            threadsSchema,
            (page) =>
              page.items.every((thread) => thread.ownerId === scope) &&
              (page.nextCursor === null ||
                (page.nextCursor !== pageParam &&
                  page.items.at(-1)?.id === page.nextCursor)),
          );
        },
        providesTags: ['SupportThreads'],
      }),
      supportThread: build.query<Thread, ThreadOwner>({
        queryFn(owner, api, _options, request) {
          return allowed(api.extra, owner.scope) &&
            z.uuid().safeParse(owner.id).success
            ? read(
                request,
                `/api/v1/support/threads/${owner.id}`,
                threadSchema,
                (thread) =>
                  thread.id === owner.id && thread.ownerId === owner.scope,
              )
            : { error: denied };
        },
        providesTags: (_result, _error, owner) => [
          { type: 'SupportThread', id: owner.id },
        ],
      }),
      supportHistory: build.infiniteQuery<
        z.infer<typeof historySchema>,
        ThreadOwner,
        string
      >({
        infiniteQueryOptions: {
          initialPageParam: '0',
          getNextPageParam: (page) => page.nextCursor ?? undefined,
        },
        queryFn({ queryArg: owner, pageParam }, api, _options, request) {
          if (
            !allowed(api.extra, owner.scope) ||
            !z.uuid().safeParse(owner.id).success
          )
            return { error: denied };
          return read(
            request,
            `/api/v1/support/threads/${owner.id}/messages?after=${pageParam}&limit=50`,
            historySchema,
            (page) =>
              page.items.every(
                (message, index) =>
                  message.threadId === owner.id &&
                  BigInt(message.id) >
                    BigInt(
                      index === 0
                        ? pageParam
                        : (page.items[index - 1]?.id ?? '0'),
                    ),
              ) &&
              (page.nextCursor === null ||
                page.nextCursor === page.items.at(-1)?.id),
          );
        },
        providesTags: (_result, _error, owner) => [
          { type: 'SupportMessages', id: owner.id },
        ],
      }),
      createSupportThread: build.mutation<
        Thread,
        { scope: string; clientId: string; subject: string }
      >({
        queryFn(input, api, _options, request) {
          return allowed(api.extra, input.scope)
            ? read(
                request,
                {
                  url: '/api/v1/support/threads',
                  method: 'POST',
                  body: { clientId: input.clientId, subject: input.subject },
                },
                threadSchema,
                (thread) => thread.ownerId === input.scope,
              )
            : { error: denied };
        },
        invalidatesTags: ['SupportThreads'],
      }),
      sendSupportMessage: build.mutation<
        Message,
        ThreadOwner & { clientId: string; body: string }
      >({
        queryFn(input, api, _options, request) {
          return allowed(api.extra, input.scope)
            ? read(
                request,
                {
                  url: `/api/v1/support/threads/${input.id}/messages`,
                  method: 'POST',
                  body: { clientId: input.clientId, body: input.body },
                },
                messageSchema,
                (message) =>
                  message.threadId === input.id &&
                  message.clientId === input.clientId &&
                  message.authorId === input.scope &&
                  message.body === input.body,
              )
            : { error: denied };
        },
        invalidatesTags: (_result, _error, input) => [
          { type: 'SupportMessages', id: input.id },
          { type: 'SupportThread', id: input.id },
        ],
      }),
      reopenSupportThread: build.mutation<
        Thread,
        ThreadOwner & { expectedVersion: number }
      >({
        queryFn(input, api, _options, request) {
          return allowed(api.extra, input.scope)
            ? read(
                request,
                {
                  url: `/api/v1/support/threads/${input.id}`,
                  method: 'PATCH',
                  body: {
                    status: 'open',
                    expectedVersion: input.expectedVersion,
                  },
                },
                threadSchema,
                (thread) =>
                  thread.id === input.id && thread.ownerId === input.scope,
              )
            : { error: denied };
        },
        invalidatesTags: (_result, _error, input) => [
          'SupportThreads',
          { type: 'SupportThread', id: input.id },
        ],
      }),
    }),
  });
