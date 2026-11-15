import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
} from 'react-router-dom';
import { z } from 'zod';
import { useSession } from '../auth';
import { Button } from '../../shared/ui/button';
import { contentApi, contentError } from './api';
import { ContentShell, ContentForm, ContentError } from './ui';
import { bannerInput, moderation, campaignInput } from './contracts';
import type { Banner, Receipt } from './contracts';
import { useContentAction } from './actions';
const validId = (id: unknown) => z.uuid().safeParse(id).success;
function checkReceipt(
  r: Receipt | undefined,
  rows: { id: string; version: number; status: string }[],
  required = false,
) {
  if (!r) return;
  const current = rows.find((v) => v.id === r.id);
  if (
    (required && !current) ||
    (current &&
      r.version !== undefined &&
      (current.version < r.version ||
        (current.version === r.version && current.status !== r.status)))
  )
    throw new Error('Acknowledged operation readback mismatch.');
}
export function AdminBannersPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Banners key={user.id} scope={user.id} />
  ) : null;
}
function Banners({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams(),
    after = params.get('after') ?? undefined,
    edit = params.get('edit') ?? undefined;
  const valid =
    (after === undefined || validId(after)) &&
    (edit === undefined || validId(edit));
  const q = contentApi.useBannersQuery(
    { scope, after },
    { skip: !valid, refetchOnMountOrArgChange: true },
  );
  const rows = q.currentData?.items ?? [],
    selected = rows.find((v) => v.id === edit);
  const action = useContentAction(scope, JSON.stringify(rows), async (r) => {
    const fresh = await q.refetch().unwrap();
    checkReceipt(r, fresh.items, !!edit);
  });
  return (
    <ContentShell title="Storefront content">
      <p>
        Manage banner content using an existing catalogue image. Public
        visibility also depends on the image product, target eligibility and UTC
        schedule. No separate banner upload or deletion API exists. Find product
        and image IDs under Catalogue → Edit product → Product images.
      </p>
      {!valid ? (
        <p role="alert">Invalid banner cursor or ID.</p>
      ) : q.isError ? (
        <ContentError
          message={contentError(q.error)}
          retry={() => void q.refetch()}
        />
      ) : !q.currentData ? (
        <p role="status">Loading banners…</p>
      ) : (
        <>
          {action.panel}
          <div className="content-grid">
            <section className="content-card">
              <h2>Homepage banners</h2>
              <p>
                At most 20 banners, ordered by UUID. No global active count is
                inferred.
              </p>
              {rows.map((b) => (
                <article key={b.id}>
                  <h3>{b.title}</h3>
                  <p className="content-message">{b.body}</p>
                  <p>
                    {b.status} · Version {b.version}
                  </p>
                  <p>
                    UTC: {b.startsAt ?? 'No start'} to {b.endsAt ?? 'No end'}{' '}
                    (exclusive)
                  </p>
                  <p>
                    Image {b.imageId} · Product {b.imageProductId}
                  </p>
                  <p>
                    Target {b.targetType}: {b.targetId}
                  </p>
                  <Link
                    to={`?${new URLSearchParams({ ...Object.fromEntries(params), edit: b.id })}`}
                  >
                    Edit banner {b.title}
                  </Link>
                </article>
              ))}
              {!rows.length && <p>No banners on this page.</p>}
              <nav aria-label="Banner pages" className="content-toolbar">
                {after && <Link to="/admin/content">First banner page</Link>}
                {q.currentData.nextCursor && (
                  <Link to={`?after=${q.currentData.nextCursor}`}>
                    Next banner page
                  </Link>
                )}
              </nav>
            </section>
            <section className="content-card">
              <h2>{edit ? 'Edit banner' : 'Add banner'}</h2>
              {edit && !selected ? (
                <p role="alert">
                  This banner is not on the current page. Return to its listing
                  page to edit.
                </p>
              ) : (
                !action.confirming && (
                  <BannerForm
                    key={`${selected?.id ?? 'new'}-${selected?.version ?? 0}-${action.epoch}`}
                    value={selected}
                    blocked={action.blocked || q.isFetching}
                    submit={(body) =>
                      action.prepare({
                        kind: 'banner',
                        ...(selected ? { id: selected.id } : {}),
                        body: {
                          ...body,
                          ...(selected
                            ? { expectedVersion: selected.version }
                            : {}),
                        },
                      })
                    }
                  />
                )
              )}{' '}
              {edit && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const p = new URLSearchParams(params);
                    p.delete('edit');
                    setParams(p);
                  }}
                >
                  Add a different banner
                </Button>
              )}
            </section>
          </div>
        </>
      )}
    </ContentShell>
  );
}
function BannerForm({
  value,
  blocked,
  submit,
}: {
  value?: Banner;
  blocked: boolean;
  submit: (v: z.infer<typeof bannerInput>) => void;
}) {
  return (
    <ContentForm
      title={value ? 'Banner replacement' : 'Banner creation'}
      blocked={blocked}
      fields={[
        { name: 'title', label: 'Banner title', initial: value?.title },
        {
          name: 'body',
          label: 'Banner text',
          multiline: true,
          initial: value?.body,
        },
        {
          name: 'imageId',
          label: 'Existing product image ID',
          initial: value?.imageId,
        },
        {
          name: 'targetType',
          label: 'Target type',
          options: ['product', 'category'],
          initial: value?.targetType,
        },
        { name: 'targetId', label: 'Target ID', initial: value?.targetId },
        {
          name: 'status',
          label: 'Banner status',
          options: ['draft', 'published', 'archived'],
          initial: value?.status,
        },
        {
          name: 'startsAt',
          label: 'Starts at (UTC, optional)',
          type: 'datetime-local',
          initial: value?.startsAt?.slice(0, 19),
        },
        {
          name: 'endsAt',
          label: 'Ends at (UTC, exclusive, optional)',
          type: 'datetime-local',
          initial: value?.endsAt?.slice(0, 19),
        },
      ]}
      prepare={(v) => {
        const date = (s: string | undefined) =>
          s ? `${s}${s.length === 16 ? ':00' : ''}Z` : null;
        submit(
          bannerInput.parse({
            ...v,
            startsAt: date(v.startsAt),
            endsAt: date(v.endsAt),
          }),
        );
      }}
    />
  );
}
export function AdminReviewsPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Reviews key={user.id} scope={user.id} />
  ) : null;
}
function Reviews({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams(),
    after = params.get('after') ?? undefined,
    status = params.get('status') ?? 'all';
  const valid =
    (after === undefined || validId(after)) &&
    ['all', 'pending', 'approved', 'rejected'].includes(status);
  const q = contentApi.useReviewsQuery(
      { scope, after },
      { skip: !valid, refetchOnMountOrArgChange: true },
    ),
    rows = q.currentData?.items ?? [];
  const action = useContentAction(scope, JSON.stringify(rows), async (r) => {
    checkReceipt(r, (await q.refetch().unwrap()).items, true);
  });
  return (
    <ContentShell title="Review moderation">
      <p>
        Moderate content consistently regardless of rating. Filters apply only
        to this page; no customer names or purchase details are projected.
      </p>
      {!valid ? (
        <p role="alert">Invalid review cursor or filter.</p>
      ) : q.isError ? (
        <ContentError
          message={contentError(q.error)}
          retry={() => void q.refetch()}
        />
      ) : !q.currentData ? (
        <p role="status">Loading reviews…</p>
      ) : (
        <>
          {action.panel}
          <label>
            Status on this page{' '}
            <select
              value={status}
              onChange={(e) => {
                const p = new URLSearchParams(params);
                p.set('status', e.target.value);
                setParams(p);
              }}
            >
              {['all', 'pending', 'approved', 'rejected'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {rows
            .filter((r) => status === 'all' || r.status === status)
            .map((r) => (
              <section className="content-card" key={r.id}>
                <h2>Review {r.id}</h2>
                <p>
                  Product {r.productId} · {r.rating}/5 · {r.status} · Version{' '}
                  {r.version}
                </p>
                <p className="content-message">{r.body}</p>
                {!action.confirming && (
                  <ContentForm
                    key={`${r.version}-${action.epoch}`}
                    title={`Moderation ${r.id}`}
                    blocked={
                      action.blocked || q.isFetching || r.version >= 4294967295
                    }
                    fields={[
                      {
                        name: 'decision',
                        label: 'Decision',
                        options: ['approved', 'rejected'],
                      },
                      {
                        name: 'reasonCode',
                        label: 'Moderation reason',
                        options: [
                          'appropriate',
                          'spam',
                          'abuse',
                          'personal_data',
                          'irrelevant',
                        ],
                      },
                    ]}
                    prepare={(v) =>
                      action.prepare({
                        kind: 'moderate',
                        id: r.id,
                        body: moderation.parse({
                          ...v,
                          expectedVersion: r.version,
                        }),
                      })
                    }
                  />
                )}
              </section>
            ))}
          {!rows.some((r) => status === 'all' || r.status === status) && (
            <p>No reviews match on this page.</p>
          )}
          <nav aria-label="Review pages" className="content-toolbar">
            {after && <Link to={`?status=${status}`}>First review page</Link>}
            {q.currentData.nextCursor && (
              <Link to={`?after=${q.currentData.nextCursor}&status=${status}`}>
                Next review page
              </Link>
            )}
          </nav>
        </>
      )}
    </ContentShell>
  );
}
export function AdminCampaignsPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Campaigns key={user.id} scope={user.id} />
  ) : null;
}
function Campaigns({ scope }: { scope: string }) {
  const { campaignId } = useParams(),
    navigate = useNavigate();
  const valid = campaignId === undefined || validId(campaignId);
  const q = contentApi.useCampaignQuery(
    { scope, id: campaignId ?? '' },
    { skip: !campaignId || !valid, refetchOnMountOrArgChange: true },
  );
  const [load] = contentApi.useLazyCampaignQuery();
  const action = useContentAction(
    scope,
    JSON.stringify(q.currentData),
    async (r) => {
      if (r) {
        const d = await load({ scope, id: r.id }, false).unwrap();
        checkReceipt(r, [d], true);
        if (
          r.status === 'dispatched' &&
          (d.status !== 'dispatched' || d.version < 2)
        )
          throw new Error('Dispatch readback mismatch.');
        if (!campaignId)
          navigate(`/admin/content/campaigns/${r.id}`, { replace: true });
      } else if (campaignId) await q.refetch().unwrap();
    },
  );
  return (
    <ContentShell title="Marketing campaigns">
      <p>
        Campaign content is immutable. Only known-ID metadata can be read; there
        is no campaign directory, saved-content read, audience preview or
        contact export. Dispatch freezes the eligible audience once. Queued,
        fake accepted and transport accepted states do not prove recipient
        delivery or reading.
      </p>
      {!valid ? (
        <p role="alert">Enter a valid campaign ID.</p>
      ) : q.isError ? (
        <ContentError
          message={contentError(q.error)}
          retry={() => void q.refetch()}
        />
      ) : (
        <>
          {action.panel}
          {campaignId ? (
            !q.currentData ? (
              <p role="status">Loading campaign…</p>
            ) : (
              <section className="content-card">
                <h2>Campaign {q.currentData.id}</h2>
                <p>
                  {q.currentData.status} · Version {q.currentData.version}
                </p>
                <h3>Recorded delivery states</h3>
                <ul>
                  {q.currentData.deliveryStates.map((s) => (
                    <li key={s.status}>
                      {s.status.replaceAll('_', ' ')}: {s.count}
                    </li>
                  ))}
                </ul>
                {!q.currentData.deliveryStates.length && (
                  <p>No delivery-state records returned.</p>
                )}
                {q.currentData.status === 'draft' && !action.confirming && (
                  <ContentForm
                    title="Campaign dispatch"
                    fields={[]}
                    blocked={action.blocked || q.isFetching}
                    prepare={() =>
                      action.prepare({
                        kind: 'dispatch',
                        id: campaignId,
                        body: { expectedVersion: q.currentData!.version },
                      })
                    }
                  />
                )}
                <Link to="/admin/content/campaigns">
                  Create or find another campaign
                </Link>
              </section>
            )
          ) : (
            <>
              <section className="content-card">
                <h2>Create campaign</h2>
                {!action.confirming && (
                  <ContentForm
                    key={action.epoch}
                    title="Campaign creation"
                    blocked={action.blocked}
                    fields={[
                      { name: 'subject', label: 'Campaign subject' },
                      {
                        name: 'body',
                        label: 'Campaign message',
                        multiline: true,
                      },
                    ]}
                    prepare={(v) =>
                      action.prepare({
                        kind: 'create',
                        body: campaignInput.parse({
                          ...v,
                          clientId: crypto.randomUUID(),
                        }),
                      })
                    }
                  />
                )}
              </section>
              <section className="content-card">
                <ContentForm
                  title="Open campaign"
                  acknowledge={false}
                  blocked={action.blocked}
                  fields={[{ name: 'id', label: 'Campaign ID' }]}
                  prepare={(v) =>
                    navigate(`/admin/content/campaigns/${z.uuid().parse(v.id)}`)
                  }
                />
              </section>
            </>
          )}
        </>
      )}
    </ContentShell>
  );
}
export function AdminSuppressionPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Suppression key={user.id} scope={user.id} />
  ) : null;
}
function Suppression({ scope }: { scope: string }) {
  const action = useContentAction(scope, '', async () => {}, false);
  return (
    <ContentShell title="Marketing suppression">
      <section className="content-card">
        <h2>Hard suppression</h2>
        <p>
          Use a known user ID with an existing marketing preference. There is no
          recipient directory, preference lookup for other users or
          unsuppression endpoint. User opt-in cannot clear administrator
          suppression.
        </p>
        {action.panel}
        {!action.confirming && (
          <ContentForm
            key={action.epoch}
            title="Recipient suppression"
            blocked={action.blocked}
            fields={[{ name: 'userId', label: 'User ID to suppress' }]}
            prepare={(v) =>
              action.prepare({
                kind: 'suppress',
                body: { userId: z.uuid().parse(v.userId) },
              })
            }
          />
        )}
      </section>
    </ContentShell>
  );
}
export function AdminEmailPage() {
  const { user } = useSession();
  return user?.verified && user.role === 'administrator' ? (
    <Email key={user.id} scope={user.id} />
  ) : null;
}
function Email({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams(),
    id = params.get('id') ?? '',
    q = contentApi.useEmailQuery(
      { scope, id },
      { skip: !validId(id), refetchOnMountOrArgChange: true },
    );
  return (
    <ContentShell title="Email job status">
      <section className="content-card">
        <h2>Known email job</h2>
        <p>
          Metadata only: no address, payload, reset token or resend action.
          Transport acceptance is not recipient delivery or reading.
        </p>
        <ContentForm
          title="Open email job"
          acknowledge={false}
          blocked={q.isFetching}
          fields={[{ name: 'id', label: 'Email job ID', initial: id }]}
          prepare={(v) => setParams({ id: z.uuid().parse(v.id) })}
        />
        {params.has('id') && !validId(id) && (
          <p role="alert">Enter a valid email job ID.</p>
        )}
        {q.isError ? (
          <ContentError
            message={contentError(q.error)}
            retry={() => void q.refetch()}
          />
        ) : (
          q.currentData && (
            <>
              <h3>Job {q.currentData.id}</h3>
              <p>
                {q.currentData.status} · Attempts {q.currentData.attempts}
              </p>
              <p>
                Last error:{' '}
                {q.currentData.lastError === null
                  ? 'None recorded'
                  : /^[A-Z][A-Z0-9_]{0,79}$/.test(q.currentData.lastError)
                    ? q.currentData.lastError
                    : 'Recorded error; inspect protected backend records.'}
              </p>
              <ol>
                {q.currentData.attemptsHistory.map((a) => (
                  <li key={a.attempt}>
                    Attempt {a.attempt}: {a.status.replaceAll('_', ' ')}
                  </li>
                ))}
              </ol>
            </>
          )
        )}
      </section>
    </ContentShell>
  );
}
export function AdminAuditPage() {
  return (
    <ContentShell title="Audit history">
      <section className="content-card">
        <h2>Available resource histories</h2>
        <p>
          A general marketplace audit feed, actor/date search and audit export
          are not exposed by the current API. No combined or complete audit
          trail can be shown here.
        </p>
        <ul>
          <li>
            <Link to="/admin/sellers">Seller application history</Link>: open a
            seller for recorded decisions.
          </li>
          <li>
            <Link to="/admin/orders">Order lifecycle events</Link>: look up a
            known order.
          </li>
          <li>
            <Link to="/admin/finance">Payout events</Link>: open a payout
            reference.
          </li>
        </ul>
        <p>
          These resource projections have their own limits and may omit actors
          or timestamps. Support, marketing and banner writes are audited by the
          backend, but their audit records have no read endpoint. Passwords,
          credentials and identity documents are never requested here.
        </p>
      </section>
    </ContentShell>
  );
}
export function AdminStaffPage() {
  return (
    <ContentShell title="Staff & roles">
      <section className="content-card">
        <h2>Staff management unavailable</h2>
        <p>
          The current API has no staff directory, invitation, role-edit or
          revocation endpoint. Staff provisioning remains an authorized backend
          operation. Support assignments accept a known verified
          support/administrator ID; assignment does not grant exclusive queue
          access.
        </p>
      </section>
    </ContentShell>
  );
}
