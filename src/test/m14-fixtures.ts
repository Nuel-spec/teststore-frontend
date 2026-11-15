import { z } from 'zod';
import {
  bannerInput,
  moderation,
  campaignInput,
  threadDecision,
} from '../features/admin-content/contracts';
import type { Banner, Review } from '../features/admin-content/contracts';
import { messageInputSchema } from '../features/support/contracts';
import type { Thread, Message } from '../features/support/contracts';
export const m14Ids = {
  actor: '11111111-1111-4111-8111-111111111111',
  owner: '22222222-2222-4222-8222-222222222222',
  thread: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
  banner: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
  review: 'cccccccc-cccc-4ccc-8ccc-000000000001',
  campaign: 'dddddddd-dddd-4ddd-8ddd-000000000001',
  product: 'eeeeeeee-eeee-4eee-8eee-000000000001',
  image: 'ffffffff-ffff-4fff-8fff-000000000001',
  email: '99999999-9999-4999-8999-000000000001',
};
export class M14Fixture {
  threads: Thread[] = [
    {
      id: m14Ids.thread,
      ownerId: m14Ids.owner,
      assignedTo: null,
      subject: 'Synthetic support question',
      status: 'open',
      version: 1,
    },
  ];
  messages: Message[] = [
    {
      id: '9007199254740993',
      threadId: m14Ids.thread,
      authorId: m14Ids.owner,
      clientId: '88888888-8888-4888-8888-000000000001',
      body: 'Synthetic customer question',
    },
  ];
  banners: Banner[] = [
    {
      id: m14Ids.banner,
      title: 'Synthetic homepage banner',
      body: 'Plain storefront content.',
      status: 'draft',
      version: 1,
      imageId: m14Ids.image,
      imageProductId: m14Ids.product,
      targetType: 'product',
      targetId: m14Ids.product,
      startsAt: null,
      endsAt: null,
    },
  ];
  reviews: Review[] = [
    {
      id: m14Ids.review,
      productId: m14Ids.product,
      rating: 1,
      body: 'A negative but appropriate product review.',
      status: 'pending',
      version: 1,
    },
  ];
  campaigns = new Map<
    string,
    {
      id: string;
      status: 'draft' | 'dispatched';
      version: number;
      deliveryStates: { status: string; count: number | string }[];
    }
  >();
  creations = new Map<string, { body: string; id: string }>();
  sends = new Map<string, Message>();
  email = {
    id: m14Ids.email,
    status: 'dead',
    attempts: 1,
    lastError: 'SYNTHETIC_FIXTURE',
    attemptsHistory: [{ attempt: 1, status: 'failed' }],
  };
  allowed = true;
  loseNext = false;
  error: string | null = null;
  readError = false;
  badReceipt = false;
  audienceTooLarge = false;
  suppressed = new Set<string>();
  dispatches = 0;
  requests: { method: string; url: string; headers: Headers; body: unknown }[] =
    [];
  handle(
    method: string,
    url: string,
    headers: Headers,
    body: unknown,
  ): { status: number; json: unknown } {
    this.requests.push({ method, url, headers, body });
    const u = new URL(url),
      path = u.pathname,
      token = headers.get('authorization') ?? '',
      admin = token.startsWith('Bearer a'),
      support = token.startsWith('Bearer u');
    const ok = (data: unknown, status = 200) => ({
        status,
        json: { data: structuredClone(data) },
      }),
      fail = (code: string, status = 409) => ({
        status,
        json: { error: { code } },
      });
    if (
      !this.allowed ||
      (!admin && !support) ||
      (!path.startsWith('/api/v1/support') && !admin)
    )
      return fail('FORBIDDEN', 403);
    if (method === 'GET' && this.readError) return fail('UNAVAILABLE', 503);
    if (method !== 'GET' && this.error) return fail(this.error);
    const commit = (data: unknown, status = 200) => {
      if (this.loseNext) {
        this.loseNext = false;
        return fail('UNAVAILABLE', 503);
      }
      if (this.badReceipt && typeof data === 'object' && data !== null)
        return ok({ ...data, id: m14Ids.owner }, status);
      return ok(data, status);
    };
    function page<T extends { id: string }>(items: T[], limit: number) {
      const a = u.searchParams.get('after'),
        rows = items
          .filter((i) => !a || i.id > a)
          .sort((a, b) => a.id.localeCompare(b.id));
      return {
        items: rows.slice(0, limit),
        nextCursor: rows.length > limit ? rows[limit - 1]!.id : null,
      };
    }
    if (path === '/api/v1/support/threads' && method === 'GET')
      return ok(page(this.threads, 50));
    if (path.startsWith('/api/v1/support/threads/')) {
      const id = path.split('/')[5],
        t = this.threads.find((t) => t.id === id);
      if (!t) return fail('NOT_FOUND', 404);
      if (path.endsWith('/messages')) {
        if (method === 'GET') {
          const after = u.searchParams.get('after') ?? '0',
            remaining = this.messages
              .filter((m) => m.threadId === id && BigInt(m.id) > BigInt(after))
              .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
          return ok({
            items: remaining.slice(0, 50),
            nextCursor: remaining.length > 50 ? remaining[49]!.id : null,
          });
        }
        const p = messageInputSchema
          .extend({ clientId: z.uuid() })
          .safeParse(body);
        if (!p.success) return fail('INVALID_INPUT', 400);
        const old = this.sends.get(p.data.clientId);
        if (old) {
          if (old.body !== p.data.body) return fail('IDEMPOTENCY_CONFLICT');
          return ok(old, 201);
        }
        if (t.status !== 'open') return fail('THREAD_CLOSED');
        const m: Message = {
          id: (BigInt(this.messages.at(-1)?.id ?? '0') + 1n).toString(),
          threadId: t.id,
          authorId: m14Ids.actor,
          clientId: p.data.clientId,
          body: p.data.body,
        };
        this.messages.push(m);
        this.sends.set(m.clientId, m);
        return commit(m, 201);
      }
      if (method === 'GET') return ok(t);
      const p = threadDecision.safeParse(body);
      if (!p.success) return fail('INVALID_INPUT', 400);
      if (p.data.expectedVersion !== t.version)
        return fail('STALE_THREAD_VERSION');
      if (p.data.assignedTo && p.data.assignedTo !== m14Ids.actor)
        return fail('INVALID_ASSIGNEE', 400);
      Object.assign(t, {
        status: p.data.status,
        assignedTo:
          p.data.assignedTo === undefined ? t.assignedTo : p.data.assignedTo,
        version: t.version + 1,
      });
      return commit(t);
    }
    if (path === '/api/v1/admin/banners' && method === 'GET')
      return ok(page(this.banners, 20));
    if (path.startsWith('/api/v1/admin/banners')) {
      const id = path.split('/')[5],
        existing = this.banners.find((b) => b.id === id),
        p = (
          id
            ? bannerInput.safeExtend({
                expectedVersion: z.number().int().positive(),
              })
            : bannerInput
        ).safeParse(body);
      if (!p.success) return fail('INVALID_INPUT', 400);
      if (id && !existing) return fail('NOT_FOUND', 404);
      if (
        existing &&
        (!('expectedVersion' in p.data) ||
          existing.version !== p.data.expectedVersion)
      )
        return fail('STALE_BANNER_VERSION');
      const value: Banner = {
        ...bannerInput.strip().parse(p.data),
        id: id ?? 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002',
        version: (existing?.version ?? 0) + 1,
        imageProductId: m14Ids.product,
      };
      if (existing) Object.assign(existing, value);
      else this.banners.push(value);
      return commit(
        { id: value.id, status: value.status, version: value.version },
        id ? 200 : 201,
      );
    }
    if (path === '/api/v1/admin/reviews' && method === 'GET')
      return ok(page(this.reviews, 20));
    if (path.startsWith('/api/v1/admin/reviews/')) {
      const r = this.reviews.find((v) => v.id === path.split('/')[5]),
        p = moderation.safeParse(body);
      if (!r) return fail('NOT_FOUND', 404);
      if (!p.success) return fail('INVALID_INPUT', 400);
      if (r.version !== p.data.expectedVersion)
        return fail('STALE_REVIEW_VERSION');
      r.version++;
      r.status = p.data.decision;
      return commit({ id: r.id, status: r.status, version: r.version });
    }
    if (path === '/api/v1/admin/marketing/campaigns' && method === 'POST') {
      const p = campaignInput.safeParse(body);
      if (!p.success) return fail('INVALID_INPUT', 400);
      const old = this.creations.get(p.data.clientId);
      if (old) {
        if (old.body !== JSON.stringify(p.data))
          return fail('IDEMPOTENCY_CONFLICT');
        return ok(this.campaigns.get(old.id), 201);
      }
      const c = {
        id: m14Ids.campaign,
        status: 'draft' as const,
        version: 1,
        deliveryStates: [],
      };
      this.campaigns.set(c.id, c);
      this.creations.set(p.data.clientId, {
        id: c.id,
        body: JSON.stringify(p.data),
      });
      return commit(c, 201);
    }
    if (path.startsWith('/api/v1/admin/marketing/campaigns/')) {
      const c = this.campaigns.get(path.split('/')[6]!);
      if (!c) return fail('NOT_FOUND', 404);
      if (method === 'GET') return ok(c);
      if (c.status === 'dispatched')
        return ok({ id: c.id, status: 'dispatched' });
      const p = z
        .object({ expectedVersion: z.number().int().positive() })
        .safeParse(body);
      if (!p.success) return fail('INVALID_INPUT', 400);
      if (p.data.expectedVersion !== c.version)
        return fail('STALE_CAMPAIGN_VERSION');
      if (this.audienceTooLarge) return fail('AUDIENCE_TOO_LARGE', 422);
      c.status = 'dispatched';
      c.version++;
      c.deliveryStates = [{ status: 'pending', count: '2' }];
      this.dispatches++;
      return commit({ id: c.id, status: 'dispatched', recipients: 2 });
    }
    if (path === '/api/v1/admin/marketing/suppressions') {
      const p = z.object({ userId: z.uuid() }).safeParse(body);
      if (!p.success) return fail('INVALID_INPUT', 400);
      this.suppressed.add(p.data.userId);
      return commit({ suppressed: true });
    }
    if (path === `/api/v1/admin/notifications/email-jobs/${m14Ids.email}`)
      return ok(this.email);
    return fail('NOT_FOUND', 404);
  }
}
