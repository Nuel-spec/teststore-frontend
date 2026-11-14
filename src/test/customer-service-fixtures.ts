import { z } from 'zod';
import { mockUser } from './auth-fixtures';
import { CheckoutFixture, orderId } from './checkout-fixtures';
import {
  subjectSchema,
  messageInputSchema,
} from '../features/support/contracts';
import type { Thread, Message } from '../features/support/contracts';

export const threadId = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
export const supportUserId = '22222222-2222-4222-8222-222222222222';
export const customerId = mockUser().data.id;
export const initialThread: Thread = {
  id: threadId,
  ownerId: customerId,
  assignedTo: null,
  subject: 'Delivery question',
  status: 'open',
  version: 1,
};
type Reply = {
  status: number;
  json: { data?: unknown; error?: { code: string } };
};
/** Sanitized fixtures shared by isolated HTTP integration and browser tests. */
export class CustomerServiceFixture {
  checkout = new CheckoutFixture();
  threads: Thread[] = [{ ...initialThread }];
  messages: Message[] = [
    {
      id: '9007199254740993',
      threadId,
      authorId: supportUserId,
      clientId: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
      body: 'How can we help with your order?',
    },
  ];
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  private creations = new Map<string, { subject: string; thread: Thread }>();
  private sends = new Map<string, Message>();
  constructor() {
    this.checkout.order.status = 'paid';
  }
  handle(method: string, url: string, headers: Headers, body: unknown): Reply {
    this.requests.push({ method, url, headers, body });
    const parsedUrl = new URL(url, 'http://frontend.test'),
      path = parsedUrl.pathname;
    const ok = (data: unknown, status = 200): Reply => ({
      status,
      json: { data },
    });
    const fail = (code: string, status = 409): Reply => ({
      status,
      json: { error: { code } },
    });
    if (path === `/api/v1/orders/${orderId}/fulfilment`) {
      if (!headers.has('authorization') && !headers.has('x-order-token'))
        return fail('UNAUTHENTICATED', 401);
      if (headers.has('authorization') && headers.has('x-order-token'))
        return fail('AMBIGUOUS_CREDENTIALS', 400);
      return ok({
        orderId,
        paymentStatus: this.checkout.order.status,
        status: 'in_progress',
        portions: [
          {
            suborderId: '55555555-5555-4555-8555-555555555555',
            status: 'shipped',
            version: 3,
            estimate: 'Synthetic company estimate',
            completedAt: null,
          },
        ],
        events: [
          {
            suborderId: '55555555-5555-4555-8555-555555555555',
            requestId: null,
            event: 'shipped',
            createdAt: '2026-11-14T10:00:00.000000Z',
          },
        ],
      });
    }
    if (path.startsWith('/api/v1/orders'))
      return this.checkout.handle(method, path, headers, body);
    if (!headers.has('authorization')) return fail('UNAUTHENTICATED', 401);
    if (headers.has('x-guest-token') || headers.has('x-order-token'))
      return fail('AMBIGUOUS_CREDENTIALS', 400);
    if (path === '/api/v1/support/threads' && method === 'GET') {
      const after = parsedUrl.searchParams.get('after') ?? '';
      const items = this.threads
        .filter((thread) => thread.id > after)
        .sort((a, b) => a.id.localeCompare(b.id));
      return ok({
        items: items.slice(0, 50),
        nextCursor: items.length > 50 ? items[49]?.id : null,
      });
    }
    if (path === '/api/v1/support/threads' && method === 'POST') {
      const input = subjectSchema
        .extend({ clientId: z.uuid() })
        .strict()
        .safeParse(body);
      if (!input.success) return fail('INVALID_INPUT', 400);
      const prior = this.creations.get(input.data.clientId);
      if (prior)
        return prior.subject === input.data.subject
          ? ok(prior.thread, 201)
          : fail('IDEMPOTENCY_CONFLICT');
      const thread: Thread = {
        ...initialThread,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000099',
        subject: input.data.subject,
      };
      this.threads.push(thread);
      this.creations.set(input.data.clientId, {
        subject: input.data.subject,
        thread,
      });
      return ok(thread, 201);
    }
    const match = /^\/api\/v1\/support\/threads\/([^/]+)(\/messages)?$/.exec(
      path,
    );
    const thread = this.threads.find((item) => item.id === match?.[1]);
    if (!thread) return fail('NOT_FOUND', 404);
    if (!match?.[2]) {
      if (method === 'GET') return ok({ ...thread });
      const parsed = z
        .object({
          status: z.literal('open'),
          expectedVersion: z.number().int(),
        })
        .strict()
        .safeParse(body);
      if (!parsed.success) return fail('INVALID_INPUT', 400);
      if (parsed.data.expectedVersion !== thread.version)
        return fail('STALE_THREAD_VERSION');
      thread.status = 'open';
      thread.version++;
      return ok({ ...thread });
    }
    if (method === 'GET') {
      const after = parsedUrl.searchParams.get('after') ?? '0';
      const items = this.messages
        .filter(
          (item) =>
            item.threadId === thread.id && BigInt(item.id) > BigInt(after),
        )
        .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
      return ok({
        items: items.slice(0, 50),
        nextCursor: items.length > 50 ? items[49]?.id : null,
      });
    }
    const parsed = messageInputSchema
      .extend({ clientId: z.uuid() })
      .strict()
      .safeParse(body);
    if (!parsed.success) return fail('INVALID_INPUT', 400);
    const prior = this.sends.get(parsed.data.clientId);
    if (prior)
      return prior.body === parsed.data.body
        ? ok(prior, 201)
        : fail('IDEMPOTENCY_CONFLICT');
    if (thread.status === 'closed') return fail('THREAD_CLOSED');
    const highest = this.messages.reduce(
      (value, item) => (BigInt(item.id) > value ? BigInt(item.id) : value),
      9007199254740992n,
    );
    const message: Message = {
      id: String(highest + 1n),
      threadId: thread.id,
      authorId: customerId,
      clientId: parsed.data.clientId,
      body: parsed.data.body,
    };
    this.messages.push(message);
    this.sends.set(message.clientId, message);
    return ok(message, 201);
  }
}
