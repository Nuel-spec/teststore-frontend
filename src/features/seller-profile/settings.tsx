import { Link, NavLink } from 'react-router-dom';
import { useSession } from '../auth';
import { Button } from '../../shared/ui/button';
import { PageHeader } from '../../shared/ui/page-header';
import { sellerProfileApi, sellerProfileError } from './api';
import { SellerStatus } from './application';
import './seller-profile.css';

export function SellerSettingsPage({
  section,
}: {
  section: 'profile' | 'verification' | 'security';
}) {
  const session = useSession();
  const profile = sellerProfileApi.useMySellerProfileQuery(
    session.user?.id ?? '',
    { skip: !session.user, refetchOnMountOrArgChange: true },
  );
  return (
    <div className="page seller-settings">
      <PageHeader
        title="Store settings"
        description="Review your seller profile, approval and account security."
        breadcrumbs={[
          { label: 'Seller', to: '/seller' },
          { label: 'Settings' },
        ]}
      />
      <div className="seller-settings-layout">
        <nav
          className="seller-profile-card seller-settings-nav"
          aria-label="Seller settings"
        >
          <NavLink to="/seller/settings/profile">Business profile</NavLink>
          <NavLink to="/seller/settings/verification">Verification</NavLink>
          <NavLink to="/seller/settings/security">Security</NavLink>
          <NavLink to="/seller/settings/payment">Payout account</NavLink>
          <Link to="/seller/apply">Application status</Link>
        </nav>
        <div>
          {section === 'security' ? (
            <section className="seller-profile-card">
              <h2>Security</h2>
              <div className="seller-security-row">
                <div>
                  <h3>Password</h3>
                  <p>
                    Use the email password-reset flow to set a new password.
                    Resetting revokes existing sessions.
                  </p>
                </div>
                <Link
                  className="button button--secondary"
                  to="/forgot-password"
                >
                  Reset password
                </Link>
              </div>
              <div className="seller-security-row">
                <div>
                  <h3>Account email</h3>
                  <p>{session.user?.email}</p>
                </div>
                <span>
                  {session.user?.verified
                    ? 'Email verified'
                    : 'Email not verified'}
                </span>
              </div>
              <p>
                Changing account name/email, two-factor authentication and
                session-management controls are not available yet.
              </p>
            </section>
          ) : profile.isLoading ? (
            <p role="status">Loading seller profile…</p>
          ) : profile.isError ? (
            <section className="seller-profile-card" role="alert">
              <p>{sellerProfileError(profile.error)}</p>
              <Button onClick={() => void profile.refetch()}>
                Retry profile
              </Button>
            </section>
          ) : !profile.currentData ? (
            <section className="seller-profile-card">
              <h2>No seller application yet</h2>
              <p>Apply as an individual or business to begin manual review.</p>
              <Link className="button button--primary" to="/seller/apply">
                Apply to sell
              </Link>
            </section>
          ) : section === 'verification' ? (
            <>
              <SellerStatus profile={profile.currentData} />
              <section className="seller-profile-card">
                <h2>Identity verification is not available</h2>
                <p>
                  Identity status:{' '}
                  {profile.currentData.identityStatus === 'not_started'
                    ? 'Not started'
                    : profile.currentData.identityStatus}
                  . Identity has not been verified.
                </p>
                <p>
                  Manual application approval is separate from identity
                  verification. Do not submit identity numbers, documents,
                  biometrics or bank details. Document uploads and
                  identity-provider checks are not supported at this time.
                </p>
                <Button
                  variant="secondary"
                  disabled={profile.isFetching}
                  onClick={() => void profile.refetch()}
                >
                  Refresh verification status
                </Button>
              </section>
            </>
          ) : (
            <section className="seller-profile-card">
              <h2>Business profile</h2>
              <dl className="seller-profile-details">
                <dt>Store display name</dt>
                <dd>{profile.currentData.displayName}</dd>
                <dt>Seller type</dt>
                <dd>
                  {profile.currentData.sellerType === 'individual'
                    ? 'Individual'
                    : 'Business'}
                </dd>
                {profile.currentData.businessName && (
                  <>
                    <dt>Business name (self-declared)</dt>
                    <dd>{profile.currentData.businessName}</dd>
                  </>
                )}
                <dt>Phone number</dt>
                <dd>{profile.currentData.phone}</dd>
                <dt>Application status</dt>
                <dd>{profile.currentData.status}</dd>
                <dt>Account email</dt>
                <dd>{session.user?.email}</dd>
              </dl>
              <p>
                Profile editing is not available yet. Business address, primary
                category and a separate store email are not collected by the
                current application.
              </p>
              <p>
                Approved sellers can submit a payout account for finance review.
              </p>
              <Button
                variant="secondary"
                disabled={profile.isFetching}
                onClick={() => void profile.refetch()}
              >
                Refresh profile
              </Button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
