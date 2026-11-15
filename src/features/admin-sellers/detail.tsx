import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '../../shared/ui/page-header';
import { Button } from '../../shared/ui/button';
import { adminSellersApi, adminSellerError } from './api';
import {
  actionLabel,
  reasonLabels,
  reasons,
  reviewSchema,
  statusLabels,
  statusSchema,
  transitions,
} from './contracts';
import type { Audit, Decision, Review, Seller } from './contracts';
import { useAdminScope } from './owner';
import { IdentityNotice, LoadError, SellerNavigation, StatusBadge } from './ui';
import './admin-sellers.css';

export function AdminSellerDetailPage({
  reviewQueue = false,
}: {
  reviewQueue?: boolean;
}) {
  const scope = useAdminScope(),
    { sellerId } = useParams();
  const [params] = useSearchParams();
  const after = params.get('after'),
    status = params.get('status');
  const valid =
    !!sellerId &&
    z.uuid().safeParse(sellerId).success &&
    (after === null || z.uuid().safeParse(after).success) &&
    (status === null ||
      status === 'all' ||
      statusSchema.safeParse(status).success);
  const path = reviewQueue ? '/admin/verification' : '/admin/sellers';
  const back = `${path}${params.size ? `?${params.toString()}` : ''}`;
  return (
    <div className="page admin-sellers">
      <PageHeader
        title="Seller application"
        description="Review current application data and decision history before changing marketplace access."
        breadcrumbs={[
          { label: 'Admin dashboard', to: '/admin' },
          { label: reviewQueue ? 'Application review' : 'Sellers', to: back },
          { label: 'Seller application' },
        ]}
      />
      <SellerNavigation />
      <Link to={back}>Back to applications</Link>
      {!valid ? (
        <section className="admin-sellers-card" role="alert">
          <p>This application detail link is invalid.</p>
          <Link to={path}>Browse seller applications</Link>
        </section>
      ) : (
        scope &&
        sellerId && (
          <Application
            key={`${scope}-${sellerId}`}
            scope={scope}
            id={sellerId}
          />
        )
      )}
    </div>
  );
}
function Application({ scope, id }: { scope: string; id: string }) {
  const query = adminSellersApi.useAdminSellerQuery(
    { scope, id },
    { refetchOnMountOrArgChange: true },
  );
  const history = adminSellersApi.useAdminSellerAuditQuery(
    { scope, id },
    { refetchOnMountOrArgChange: true },
  );
  const fetching = query.isFetching || history.isFetching;
  const historyDenied =
    history.error &&
    'status' in history.error &&
    [401, 403].includes(Number(history.error.status));
  return (
    <>
      {!query.currentData && fetching && (
        <p role="status">Loading application and history…</p>
      )}
      {query.isError || historyDenied ? (
        <LoadError
          error={query.isError ? query.error : history.error}
          busy={fetching}
          retry={() => {
            void query.refetch();
            void history.refetch();
          }}
        />
      ) : (
        query.currentData && (
          <ReviewApplication
            scope={scope}
            seller={query.currentData}
            audit={history.currentData}
            auditError={history.isError ? history.error : undefined}
            fetching={fetching}
            refresh={async () => {
              const [seller, audit] = await Promise.all([
                query.refetch().unwrap(),
                history.refetch().unwrap(),
              ]);
              return { seller, audit };
            }}
          />
        )
      )}
    </>
  );
}
function ReviewApplication({
  scope,
  seller,
  audit,
  auditError,
  fetching,
  refresh,
}: {
  scope: string;
  seller: Seller;
  audit: Audit | undefined;
  auditError: unknown;
  fetching: boolean;
  refresh: () => Promise<{ seller: Seller; audit: Audit }>;
}) {
  const [decide] = adminSellersApi.useDecideAdminSellerMutation();
  const [review, setReview] = useState<Decision>(),
    [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [message, setMessage] = useState(''),
    [minimumVersion, setMinimumVersion] = useState<number>(),
    [formEpoch, setFormEpoch] = useState(0);
  const coherent =
    !!audit &&
    (seller.version === 1
      ? audit.length === 0
      : audit.at(-1)?.sellerVersion === seller.version &&
        audit.at(-1)?.toStatus === seller.status);
  const behind =
    minimumVersion !== undefined && seller.version < minimumVersion;
  const self = seller.userId === scope;
  const blocked =
    busy ||
    fetching ||
    locked ||
    self ||
    !coherent ||
    !!auditError ||
    behind ||
    seller.version >= 4294967295;
  const currentReview =
    review?.expectedVersion === seller.version ? review : undefined;
  async function reload() {
    setBusy(true);
    setMessage('');
    setReview(undefined);
    setFormEpoch((value) => value + 1);
    try {
      const fresh = await refresh();
      setMinimumVersion((previous) =>
        Math.max(previous ?? 0, fresh.seller.version),
      );
      setLocked(false);
      setMessage(
        'Current application and history loaded. Review them before starting a new decision.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(adminSellerError(error));
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!currentReview || blocked) return;
    setBusy(true);
    setMessage('');
    setReview(undefined);
    try {
      const receipt = await decide({
        scope,
        id: seller.id,
        userId: seller.userId,
        body: currentReview,
      }).unwrap();
      setMinimumVersion(receipt.version);
      setLocked(true);
      const fresh = await refresh();
      if (
        fresh.seller.version < receipt.version ||
        !fresh.audit.some(
          (row) =>
            row.sellerVersion === receipt.version &&
            row.toStatus === receipt.status,
        )
      )
        throw new Error('Decision readback was not confirmed.');
      setLocked(false);
      setFormEpoch((value) => value + 1);
      setMessage(
        'Decision saved. The current application and audit history have been refreshed.',
      );
    } catch (error) {
      setLocked(true);
      setMessage(adminSellerError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="admin-sellers-toolbar">
        <StatusBadge status={seller.status} />
        <span>Version {seller.version}</span>
        <Button
          variant="secondary"
          disabled={busy || fetching}
          onClick={() => void reload()}
        >
          Refresh application and history
        </Button>
      </div>
      {(busy || fetching || (behind && !locked)) && (
        <p role="status">Updating application and decision history…</p>
      )}
      {message && !busy && !fetching && (locked || !behind) && (
        <section
          className="admin-sellers-card"
          role={locked ? 'alert' : 'status'}
        >
          <p>{message}</p>
          {locked && (
            <p>
              Further decisions are locked. Refresh the application and history,
              then review the outcome. Do not repeat an uncertain decision
              blindly.
            </p>
          )}
        </section>
      )}
      <div className="admin-sellers-grid">
        <section className="admin-sellers-card">
          <h2>{seller.displayName}</h2>
          <dl className="admin-seller-details">
            <div>
              <dt>Seller type</dt>
              <dd>
                {seller.sellerType === 'business' ? 'Business' : 'Individual'}
              </dd>
            </div>
            {seller.sellerType === 'business' && (
              <div>
                <dt>Business name (self-declared)</dt>
                <dd>{seller.businessName ?? 'Not supplied'}</dd>
              </div>
            )}
            <div>
              <dt>Application phone</dt>
              <dd>{seller.phone}</dd>
            </div>
            <div>
              <dt>Seller ID</dt>
              <dd>{seller.id}</dd>
            </div>
            <div>
              <dt>Applicant account ID</dt>
              <dd>{seller.userId}</dd>
            </div>
          </dl>
          <p>
            Approval changes marketplace access. It does not grant a staff role,
            verify identity or permit seller self-publication of products.
          </p>
        </section>
        <section className="admin-sellers-card">
          <h2>Marketplace decision</h2>
          {self ? (
            <p>You cannot decide your own seller application.</p>
          ) : seller.version >= 4294967295 ? (
            <p>
              This application has reached its version limit. No further
              decision is available.
            </p>
          ) : transitions[seller.status].length === 0 ? (
            <p>
              Rejected applications cannot be reopened or edited under the
              current workflow.
            </p>
          ) : (
            <>
              {!coherent && !fetching && !auditError && (
                <p role="alert">
                  The application and decision history do not match yet. Refresh
                  both before making a decision.
                </p>
              )}
              {currentReview ? (
                <div
                  className="admin-seller-confirmation"
                  role="group"
                  aria-label="Confirm marketplace decision"
                >
                  <h3>{actionLabel(currentReview.status, seller.status)}?</h3>
                  <p>
                    {seller.displayName}: {statusLabels[seller.status]} →{' '}
                    {statusLabels[currentReview.status]}
                  </p>
                  <p>
                    Reason: {reasonLabels[currentReview.reasonCode]}. Expected
                    version: {currentReview.expectedVersion}.
                  </p>
                  <p>
                    {currentReview.status === 'suspended'
                      ? 'Suspension blocks restricted seller operations. It does not delete the account or orders.'
                      : currentReview.status === 'approved'
                        ? 'This grants seller operational access while identity remains unverified.'
                        : 'Rejection is terminal in the current application workflow.'}
                  </p>
                  <Button disabled={blocked} onClick={() => void confirm()}>
                    Confirm decision
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setReview(undefined)}
                  >
                    Cancel decision
                  </Button>
                </div>
              ) : (
                <DecisionForm
                  key={`${seller.version}-${formEpoch}`}
                  seller={seller}
                  blocked={blocked}
                  onReview={(body) => setReview(body)}
                />
              )}
            </>
          )}
        </section>
        <IdentityNotice />
      </div>
      <section className="admin-sellers-card">
        <h2>Decision history</h2>
        {auditError ? (
          <>
            <p role="alert">{adminSellerError(auditError)}</p>
            <p>
              Decision history must load before a new decision can be reviewed.
              Use Refresh application and history above.
            </p>
          </>
        ) : audit ? (
          audit.length === 0 ? (
            <p>
              No decisions recorded. Application creation is not a status
              decision.
            </p>
          ) : (
            <>
              <p>
                Recorded in application-version order. Times are shown in Lagos
                time.
              </p>
              <ol className="admin-seller-audit">
                {audit.map((row) => (
                  <li key={row.id}>
                    <h3>
                      {statusLabels[row.fromStatus]} →{' '}
                      {statusLabels[row.toStatus]} · Version {row.sellerVersion}
                    </h3>
                    <p>{reasonLabels[row.reasonCode]}</p>
                    <p>Actor ID: {row.actorId}</p>
                    <time dateTime={row.createdAt}>
                      {new Date(row.createdAt).toLocaleString('en-NG', {
                        timeZone: 'Africa/Lagos',
                      })}
                    </time>
                  </li>
                ))}
              </ol>
            </>
          )
        ) : (
          <p>Decision history is loading.</p>
        )}
      </section>
    </>
  );
}
function DecisionForm({
  seller,
  blocked,
  onReview,
}: {
  seller: Seller;
  blocked: boolean;
  onReview: (body: Decision) => void;
}) {
  const form = useForm<Review>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      status: transitions[seller.status][0],
      reasonCode: 'manual_review',
      reviewed: false,
    },
  });
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((value) =>
        onReview({
          status: value.status,
          reasonCode: value.reasonCode,
          expectedVersion: seller.version,
        }),
      )}
    >
      <fieldset className="admin-seller-fields" disabled={blocked}>
        <legend>Review marketplace access</legend>
        <label htmlFor="seller-decision-status">Decision</label>
        <select id="seller-decision-status" {...form.register('status')}>
          {transitions[seller.status].map((status) => (
            <option key={status} value={status}>
              {actionLabel(status, seller.status)}
            </option>
          ))}
        </select>
        <label htmlFor="seller-decision-reason">Decision reason</label>
        <select id="seller-decision-reason" {...form.register('reasonCode')}>
          {reasons.map((reason) => (
            <option key={reason} value={reason}>
              {reasonLabels[reason]}
            </option>
          ))}
        </select>
        <label className="admin-seller-check">
          <input
            type="checkbox"
            {...form.register('reviewed')}
            aria-invalid={!!form.formState.errors.reviewed}
            aria-describedby={
              form.formState.errors.reviewed ? 'seller-review-error' : undefined
            }
          />
          I reviewed the current application and decision history.
        </label>
        {form.formState.errors.reviewed && (
          <p id="seller-review-error" role="alert">
            {form.formState.errors.reviewed.message}
          </p>
        )}
        <Button type="submit">Review decision</Button>
      </fieldset>
    </form>
  );
}
