import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { uncertainChange } from '../basket/errors';
import { sellerFinanceApi, financeError } from './api';
import { bankInputSchema, label } from './contracts';
import type { BankInput, Scope } from './contracts';
import { useFinanceOwner } from './owner';
import { FinanceError, FinanceLinks, ModeNotice } from './ui';
import './seller-finance.css';

type Intent = { body: BankInput; key: string; uncertain: boolean };
export function SellerPayoutAccountPage() {
  const owner = useFinanceOwner();
  return owner ? (
    <PayoutAccount key={`${owner.scope}-${owner.sellerId}`} owner={owner} />
  ) : null;
}
function PayoutAccount({ owner }: { owner: Scope }) {
  const query = sellerFinanceApi.useSellerBankQuery(owner, {
    refetchOnMountOrArgChange: true,
  });
  return (
    <div className="page seller-finance">
      <PageHeader
        title="Store settings"
        description="Submit a payout account for beneficiary verification and finance approval."
        breadcrumbs={[
          { label: 'Seller dashboard', to: '/seller' },
          { label: 'Settings', to: '/seller/settings/profile' },
          { label: 'Payout account' },
        ]}
      />
      <FinanceLinks />
      <Link to="/seller/settings/profile">Back to business profile</Link>
      {query.isError ? (
        <FinanceError
          error={query.error}
          retry={() => void query.refetch()}
          busy={query.isFetching}
        />
      ) : (
        query.currentData && (
          <section className="seller-finance-card">
            <h2>Current payout account</h2>
            {query.currentData.items.length === 0 ? (
              <p>No payout account has been submitted.</p>
            ) : (
              query.currentData.items.map((bank) => (
                <div key={bank.id}>
                  <ModeNotice provider={bank.provider} />
                  <p>Status: {label(bank.status)}</p>
                  <dl className="seller-finance-details">
                    <div>
                      <dt>Bank code</dt>
                      <dd>{bank.bankCode}</dd>
                    </div>
                    <div>
                      <dt>Account number</dt>
                      <dd>••••••{bank.lastFour}</dd>
                    </div>
                    <div>
                      <dt>Submitted account name</dt>
                      <dd>{bank.accountName}</dd>
                    </div>
                    <div>
                      <dt>Resolved account name</dt>
                      <dd>{bank.resolvedName ?? 'Not resolved'}</dd>
                    </div>
                    <div>
                      <dt>Beneficiary name match</dt>
                      <dd>{bank.nameMatches ? 'Matched' : 'Not confirmed'}</dd>
                    </div>
                  </dl>
                  <p>
                    {bank.status === 'approved'
                      ? 'Finance approval is recorded for this account. Payouts still require separate staff authorization.'
                      : bank.status === 'rejected'
                        ? 'Finance rejected this submission. Review the details before submitting another account.'
                        : 'Finance approval has not been granted. Beneficiary verification is separate from finance approval and personal identity verification.'}
                  </p>
                </div>
              ))
            )}
          </section>
        )
      )}
      <AccountForm
        owner={owner}
        blocked={query.isFetching || query.isError || !query.currentData}
        loading={query.isFetching}
        refresh={async () => {
          await query.refetch().unwrap();
        }}
      />
    </div>
  );
}
function AccountForm({
  owner,
  blocked,
  loading,
  refresh,
}: {
  owner: Scope;
  blocked: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}) {
  const [submitBank, mutation] = sellerFinanceApi.useSubmitSellerBankMutation();
  const [intent, setIntent] = useState<Intent>(),
    [busy, setBusy] = useState(false),
    [reviewed, setReviewed] = useState(false),
    [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false);
  const form = useForm<BankInput>({
    resolver: zodResolver(bankInputSchema),
    defaultValues: { bankCode: '', accountNumber: '', accountName: '' },
  });
  async function send(prepared: Intent) {
    setBusy(true);
    setMessage('');
    setFailed(false);
    let accepted = false;
    try {
      const bank = await submitBank({
        ...owner,
        body: prepared.body,
        key: prepared.key,
      }).unwrap();
      accepted = true;
      form.reset();
      setIntent(undefined);
      setReviewed(false);
      await refresh();
      setMessage(
        bank.current
          ? 'Account submission recorded. Review its current verification and finance approval status above.'
          : 'This earlier submission is no longer current. Review the current payout account above.',
      );
    } catch (error) {
      setFailed(true);
      if (accepted) {
        setMessage(
          'The account submission was recorded, but the current account could not be refreshed. Refresh the account before making another change.',
        );
      } else {
        setMessage(financeError(error));
        setReviewed(false);
        setIntent(
          uncertainChange(error) ? { ...prepared, uncertain: true } : undefined,
        );
      }
    } finally {
      mutation.reset();
      setBusy(false);
    }
  }
  async function reload() {
    setBusy(true);
    setFailed(false);
    setMessage('');
    try {
      await refresh();
      setReviewed(true);
      setMessage(
        'Current payout account refreshed. Review it before submitting another account.',
      );
    } catch (error) {
      setFailed(true);
      setMessage(financeError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="seller-finance-card">
      <h2>Payout account submission</h2>
      <p>
        Submitting an account replaces your current submission and requires
        finance review. Existing submitted transfers keep their original
        destination. This form does not request a payout or verify personal
        identity.
      </p>
      <form
        noValidate
        onSubmit={form.handleSubmit((body) => {
          setMessage('');
          setFailed(false);
          setReviewed(false);
          setIntent({ body, key: crypto.randomUUID(), uncertain: false });
        })}
      >
        <fieldset
          disabled={blocked || busy || !!intent}
          className="seller-finance-fields"
        >
          <legend>Bank details</legend>
          <Field
            label="Bank code"
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            error={form.formState.errors.bankCode?.message}
            {...form.register('bankCode')}
          />
          <p>
            Enter the bank’s numeric transfer code. Confirm it with your bank or
            company finance.
          </p>
          <Field
            label="Account number"
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            error={form.formState.errors.accountNumber?.message}
            {...form.register('accountNumber')}
          />
          <Field
            label="Account name"
            autoComplete="off"
            maxLength={150}
            error={form.formState.errors.accountName?.message}
            {...form.register('accountName')}
          />
          <Button type="submit">Review account submission</Button>
        </fieldset>
      </form>
      {intent && (
        <div
          className="seller-finance-review"
          role="group"
          aria-label={
            intent.uncertain
              ? 'Recover account submission'
              : 'Confirm payout account'
          }
        >
          <h3>
            {intent.uncertain
              ? 'Submission outcome is uncertain'
              : 'Confirm payout account'}
          </h3>
          <p>
            Bank code {intent.body.bankCode} · Account ending{' '}
            {intent.body.accountNumber.slice(-4)} · {intent.body.accountName}
          </p>
          {intent.uncertain ? (
            <>
              <p>
                Your request may already have been saved. Retry only the
                identical saved submission or refresh and review the current
                account. Keep this page open for exact retry; after leaving,
                review the current account before a new submission.
              </p>
              <Button
                disabled={busy || blocked}
                onClick={() => void send(intent)}
              >
                Retry same account submission
              </Button>
              <Button
                variant="secondary"
                disabled={busy || blocked || !reviewed}
                onClick={() => {
                  setIntent(undefined);
                  form.reset();
                  setMessage(
                    'Saved retry discarded after review. No new account was submitted.',
                  );
                  setFailed(false);
                }}
              >
                Discard saved retry after review
              </Button>
            </>
          ) : (
            <>
              <p>
                Confirm these details before sending them for beneficiary
                verification and finance review.
              </p>
              <Button
                disabled={busy || blocked}
                onClick={() => void send(intent)}
              >
                Confirm account submission
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setIntent(undefined)}
              >
                Keep current account
              </Button>
            </>
          )}
        </div>
      )}
      <div className="seller-finance-toolbar">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void reload()}
        >
          Refresh account
        </Button>
      </div>
      {(busy || loading) && <p role="status">Updating payout account…</p>}
      {message && !busy && !loading && (
        <p role={failed ? 'alert' : 'status'}>{message}</p>
      )}
    </section>
  );
}
