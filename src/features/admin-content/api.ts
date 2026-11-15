import { z } from 'zod';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { baseApi } from '../../shared/api/base-api';
import { BearerCredentials } from '../../shared/api/bearer-credentials';
import {
  banner,
  bannerInput,
  review,
  moderation,
  campaign,
  campaignInput,
  campaignReceipt,
  emailJob,
  receipt,
} from './contracts';
import type { ContentOperation, Receipt } from './contracts';
const invalid: FetchBaseQueryError = {
  status: 'CUSTOM_ERROR',
  error: 'Content outcome could not be confirmed.',
};
const errorSchema = z.object({
  data: z.object({ error: z.object({ code: z.string() }) }).optional(),
});
const messages: Record<string, string> = {
  FORBIDDEN: 'Administrator permission is required.',
  NOT_FOUND: 'The requested record, image or target is unavailable.',
  UNAUTHENTICATED: 'Sign in again.',
  STALE_BANNER_VERSION: 'Banner changed. Refresh and review.',
  STALE_REVIEW_VERSION: 'Review changed. Refresh and review.',
  STALE_CAMPAIGN_VERSION: 'Campaign changed. Refresh and review.',
  IDEMPOTENCY_CONFLICT:
    'The saved request ID belongs to different content. Investigate before creating another.',
  AUDIENCE_TOO_LARGE:
    'Audience exceeds 500 recipients. Dispatch was not completed.',
  INVALID_INPUT: 'Check the plain text, IDs and UTC schedule.',
  RATE_LIMITED: 'Too many attempts. Wait before retrying.',
};
export function contentError(e: unknown) {
  const p = errorSchema.safeParse(e);
  return (
    (p.success && messages[p.data.data?.error.code ?? '']) ||
    'The outcome could not be confirmed. Refresh and investigate before another action.'
  );
}
export function uncertain(e: unknown) {
  const p = z
    .object({ status: z.union([z.string(), z.number()]) })
    .safeParse(e);
  return (
    !p.success || typeof p.data.status !== 'number' || p.data.status >= 500
  );
}
function safe(e: FetchBaseQueryError): FetchBaseQueryError {
  const p = errorSchema.safeParse(e);
  return typeof e.status === 'number'
    ? {
        status: e.status,
        data: {
          error: {
            code:
              p.success && messages[p.data.data?.error.code ?? '']
                ? p.data.data?.error.code
                : 'REQUEST_FAILED',
          },
        },
      }
    : invalid;
}
const envelope = <T extends z.ZodType>(s: T, v: unknown) =>
  z.object({ data: s }).safeParse(v);
const auth = (v: unknown) => v instanceof BearerCredentials && !!v.accessToken;
export const contentApi = baseApi
  .enhanceEndpoints({ addTagTypes: ['AdminContent', 'PublicCatalogue'] })
  .injectEndpoints({
    endpoints: (build) => ({
      publicBanners: build.query<
        { items: z.infer<typeof banner>[]; nextCursor: string | null },
        { after?: string }
      >({
        async queryFn(a, _api, _o, request) {
          if (a.after !== undefined && !z.uuid().safeParse(a.after).success)
            return { error: invalid };
          const r = await request({
            url: '/api/v1/banners',
            params: { after: a.after, limit: 20 },
          });
          if (r.error) return { error: invalid };
          const p = envelope(
            z.object({
              items: z.array(banner).max(20),
              nextCursor: z.uuid().nullable(),
            }),
            r.data,
          );
          return p.success &&
            validPage(p.data.data, a.after) &&
            p.data.data.items.every((b) => b.status === 'published')
            ? { data: p.data.data }
            : { error: invalid };
        },
        providesTags: ['PublicCatalogue'],
      }),
      banners: build.query<
        { items: z.infer<typeof banner>[]; nextCursor: string | null },
        { scope: string; after?: string }
      >({
        async queryFn(a, api, _o, request) {
          if (
            !auth(api.extra) ||
            (a.after !== undefined && !z.uuid().safeParse(a.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: '/api/v1/admin/banners',
            params: { after: a.after, limit: 20 },
          });
          if (r.error) return { error: safe(r.error) };
          const p = envelope(
            z.object({
              items: z.array(banner).max(20),
              nextCursor: z.uuid().nullable(),
            }),
            r.data,
          );
          return p.success && validPage(p.data.data, a.after)
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminContent'],
      }),
      reviews: build.query<
        { items: z.infer<typeof review>[]; nextCursor: string | null },
        { scope: string; after?: string }
      >({
        async queryFn(a, api, _o, request) {
          if (
            !auth(api.extra) ||
            (a.after !== undefined && !z.uuid().safeParse(a.after).success)
          )
            return { error: invalid };
          const r = await request({
            url: '/api/v1/admin/reviews',
            params: { after: a.after, limit: 20 },
          });
          if (r.error) return { error: safe(r.error) };
          const p = envelope(
            z.object({
              items: z.array(review).max(20),
              nextCursor: z.uuid().nullable(),
            }),
            r.data,
          );
          return p.success && validPage(p.data.data, a.after)
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminContent'],
      }),
      campaign: build.query<
        z.infer<typeof campaign>,
        { scope: string; id: string }
      >({
        async queryFn(a, api, _o, request) {
          if (!auth(api.extra) || !z.uuid().safeParse(a.id).success)
            return { error: invalid };
          const r = await request(`/api/v1/admin/marketing/campaigns/${a.id}`);
          if (r.error) return { error: safe(r.error) };
          const p = envelope(campaign, r.data);
          return p.success && p.data.data.id === a.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
        providesTags: ['AdminContent'],
      }),
      email: build.query<
        z.infer<typeof emailJob>,
        { scope: string; id: string }
      >({
        async queryFn(a, api, _o, request) {
          if (!auth(api.extra) || !z.uuid().safeParse(a.id).success)
            return { error: invalid };
          const r = await request(
            `/api/v1/admin/notifications/email-jobs/${a.id}`,
          );
          if (r.error) return { error: safe(r.error) };
          const p = envelope(emailJob, r.data);
          return p.success && p.data.data.id === a.id
            ? { data: p.data.data }
            : { error: invalid };
        },
        keepUnusedDataFor: 0,
      }),
      contentOperation: build.mutation<
        Receipt,
        { scope: string; op: ContentOperation }
      >({
        async queryFn({ op }, api, _o, request) {
          if (
            !auth(api.extra) ||
            ('id' in op &&
              op.id !== undefined &&
              !z.uuid().safeParse(op.id).success)
          )
            return { error: invalid };
          const schema =
            op.kind === 'banner'
              ? op.id
                ? bannerInput.safeExtend({
                    expectedVersion: z.number().int().min(1).max(4294967294),
                  })
                : bannerInput
              : op.kind === 'moderate'
                ? moderation
                : op.kind === 'create'
                  ? campaignInput
                  : op.kind === 'dispatch'
                    ? z
                        .object({
                          expectedVersion: z.number().int().positive(),
                        })
                        .strict()
                    : z.object({ userId: z.uuid() }).strict();
          if (!schema.safeParse(op.body).success) return { error: invalid };
          const url =
            op.kind === 'banner'
              ? `/api/v1/admin/banners${op.id ? `/${op.id}` : ''}`
              : op.kind === 'moderate'
                ? `/api/v1/admin/reviews/${op.id}`
                : op.kind === 'create'
                  ? '/api/v1/admin/marketing/campaigns'
                  : op.kind === 'dispatch'
                    ? `/api/v1/admin/marketing/campaigns/${op.id}/dispatch`
                    : '/api/v1/admin/marketing/suppressions';
          const r = await request({
            url,
            method:
              op.kind === 'moderate'
                ? 'PATCH'
                : op.kind === 'banner' && op.id
                  ? 'PUT'
                  : 'POST',
            body: op.body,
          });
          if (r.error) return { error: safe(r.error) };
          if (op.kind === 'suppress') {
            const p = envelope(
              z.object({ suppressed: z.literal(true) }),
              r.data,
            );
            return p.success
              ? { data: { id: op.body.userId, status: 'suppressed' } }
              : { error: invalid };
          }
          const p = envelope(
            op.kind === 'create' ? campaignReceipt : receipt,
            r.data,
          );
          if (!p.success) return { error: invalid };
          const d = p.data.data;
          if (
            ('id' in op && op.id !== undefined && d.id !== op.id) ||
            (op.kind === 'banner' &&
              (d.status !== op.body.status ||
                d.version !== (op.body.expectedVersion ?? 0) + 1)) ||
            (op.kind === 'moderate' &&
              (d.status !== op.body.decision ||
                d.version !== op.body.expectedVersion + 1)) ||
            (op.kind === 'dispatch' && d.status !== 'dispatched')
          )
            return { error: invalid };
          return {
            data:
              op.kind === 'dispatch'
                ? { ...d, version: op.body.expectedVersion + 1 }
                : d,
          };
        },
        invalidatesTags: ['AdminContent', 'PublicCatalogue'],
      }),
    }),
  });
function validPage(
  p: { items: { id: string }[]; nextCursor: string | null },
  after?: string,
) {
  return (
    p.items.every((v, i) =>
      i ? v.id > p.items[i - 1]!.id : after === undefined || v.id > after,
    ) &&
    (p.nextCursor === null || p.nextCursor === p.items.at(-1)?.id)
  );
}
