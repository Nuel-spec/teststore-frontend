import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSession } from '../auth';
import { uncertainChange } from '../basket/errors';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { PageHeader } from '../../shared/ui/page-header';
import { sellerProfileApi, sellerProfileError } from './api';
import { applicationSchema } from './contracts';
import type { SellerApplication, SellerProfile } from './contracts';
import './seller-profile.css';

export function SellerStatus({ profile }: { profile: SellerProfile }) {
  const copy = {
    pending: [
      'Application pending',
      'Your application is awaiting manual review. You cannot open seller operations until approved.',
    ],
    approved: [
      'Seller application approved',
      'You can access seller operations. Manual seller approval does not mean identity verification.',
    ],
    rejected: [
      'Seller application rejected',
      'Contact support for help. Resubmission is not currently available.',
    ],
    suspended: [
      'Seller access suspended',
      'Seller operations are unavailable while suspended. Your application and settings remain available.',
    ],
  } as const;
  return (
    <section className="seller-profile-card" aria-label="Application status">
      <p className="eyebrow">Seller application</p>
      <h2>{copy[profile.status][0]}</h2>
      <p>{copy[profile.status][1]}</p>
      <p>Identity: not started · not verified</p>
      <div className="seller-profile-actions">
        <Link to="/seller/settings/profile">View profile & settings</Link>
        {profile.status === 'approved' && (
          <Link className="button button--primary" to="/seller">
            Open seller workspace
          </Link>
        )}
        <Link to="/support">Contact support</Link>
      </div>
    </section>
  );
}
export function SellerApplicationPage() {
  const { user } = useSession();
  return user ? <Application key={user.id} scope={user.id} /> : null;
}
function Application({ scope }: { scope: string }) {
  const profile = sellerProfileApi.useMySellerProfileQuery(scope, {
    refetchOnMountOrArgChange: true,
  });
  const [submit, submission] = sellerProfileApi.useApplyForSellerMutation();
  const form = useForm<SellerApplication>({
    resolver: zodResolver(applicationSchema),
    shouldUnregister: true,
    defaultValues: { sellerType: 'individual', displayName: '', phone: '' },
  });
  const type = useWatch({ control: form.control, name: 'sellerType' });
  const [uncertain, setUncertain] = useState(false),
    [message, setMessage] = useState('');
  const errors = form.formState.errors;
  return (
    <div className="seller-application-content">
      <PageHeader
        title="Apply to sell"
        description="Tell us about your store. Individual and business applications are welcome."
      />
      {profile.isLoading ? (
        <p role="status">Loading your application…</p>
      ) : profile.isError ? (
        <div role="alert">
          <p>{sellerProfileError(profile.error)}</p>
          <Button onClick={() => void profile.refetch()}>
            Retry application
          </Button>
        </div>
      ) : profile.currentData ? (
        <>
          <SellerStatus profile={profile.currentData} />
          <Button
            variant="secondary"
            disabled={profile.isFetching}
            onClick={() => void profile.refetch()}
          >
            Refresh application status
          </Button>
        </>
      ) : (
        <section className="seller-profile-card">
          <h2>Your store details</h2>
          <p>
            Applications are reviewed manually. A business name is self-declared
            and does not verify business registration.
          </p>
          <form
            className="seller-profile-form"
            noValidate
            onSubmit={form.handleSubmit(async (application) => {
              setMessage('');
              try {
                await submit({ scope, application }).unwrap();
              } catch (error) {
                setUncertain(uncertainChange(error));
                setMessage(sellerProfileError(error));
              }
            })}
          >
            <fieldset
              disabled={
                submission.isLoading ||
                submission.isSuccess ||
                uncertain ||
                profile.isFetching
              }
            >
              <legend>Application details</legend>
              <div className="field">
                <label htmlFor="seller-type">Seller type</label>
                <select id="seller-type" {...form.register('sellerType')}>
                  <option value="individual">Individual</option>
                  <option value="business">Business</option>
                </select>
              </div>
              <Field
                label="Store display name"
                autoComplete="organization"
                {...form.register('displayName')}
                error={errors.displayName?.message}
              />
              {type === 'business' && (
                <Field
                  label="Business name"
                  {...form.register('businessName')}
                  error={
                    'businessName' in errors
                      ? errors.businessName?.message
                      : undefined
                  }
                />
              )}
              <Field
                label="Phone number"
                type="tel"
                autoComplete="tel"
                {...form.register('phone')}
                error={errors.phone?.message}
              />
            </fieldset>
            <p>
              No identity numbers, documents, biometrics or bank details are
              collected here.
            </p>
            <Button
              type="submit"
              disabled={
                submission.isLoading ||
                submission.isSuccess ||
                uncertain ||
                profile.isFetching
              }
            >
              {submission.isLoading
                ? 'Submitting application…'
                : 'Submit seller application'}
            </Button>
          </form>
          {message && <p role="alert">{message}</p>}
          {uncertain && (
            <p>
              The submission may have succeeded. Do not submit another
              application. Refresh your application to recover its status, or
              contact support.
            </p>
          )}
          {(uncertain || message) && (
            <Button
              variant="secondary"
              disabled={profile.isFetching}
              onClick={() => void profile.refetch()}
            >
              Refresh application
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
