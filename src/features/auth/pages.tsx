import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Brand } from '../../shared/ui/brand';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { PageTitle } from '../../shared/ui/page-title';
import { authApi } from './api';
import {
  emailBodySchema,
  loginSchema,
  signupSchema,
  resetSchema,
  tokenSchema,
} from './contracts';
import { useSession } from './session';
import { safeReturnTo } from './return-to';
import { authErrorMessage } from './error-message';
import './auth.css';

type Mode =
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'reset-password'
  | 'verify-email'
  | 'request-verification';
const content: Record<
  Mode,
  { title: string; description: string; button: string }
> = {
  login: {
    title: 'Sign in to your account',
    description: 'Use your email and password to continue.',
    button: 'Sign in',
  },
  signup: {
    title: 'Join TestStore',
    description: 'Create an account without interrupting your shopping.',
    button: 'Create account',
  },
  'forgot-password': {
    title: 'Forgot your password?',
    description: 'Enter your email to request a password reset token.',
    button: 'Send reset email',
  },
  'reset-password': {
    title: 'Create a new password',
    description: 'Enter the token from your email and choose a new password.',
    button: 'Reset password',
  },
  'verify-email': {
    title: 'Verify your email',
    description: 'Enter the verification token from your email.',
    button: 'Verify email',
  },
  'request-verification': {
    title: 'Request a verification email',
    description: 'Enter your email to request a new verification token.',
    button: 'Send verification email',
  },
};

function schemaFor(mode: Mode) {
  return z
    .object({
      name: z.string(),
      email: z.string(),
      password: z.string(),
      token: z.string(),
    })
    .superRefine((values, ctx) => {
      const schema =
        mode === 'signup'
          ? signupSchema
          : mode === 'login'
            ? loginSchema
            : mode === 'reset-password'
              ? resetSchema
              : mode === 'verify-email'
                ? z.object({ token: tokenSchema })
                : emailBodySchema;
      const result = schema.safeParse(values);
      if (!result.success)
        for (const issue of result.error.issues)
          ctx.addIssue({
            code: 'custom',
            path: issue.path,
            message: issue.message,
          });
    });
}

export function AuthPage({ mode }: { mode: Mode }) {
  const session = useSession();
  const [search] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [register] = authApi.useRegisterMutation();
  const [forgot] = authApi.useForgotPasswordMutation();
  const [verify] = authApi.useVerifyEmailMutation();
  const [requestVerification] = authApi.useRequestVerificationMutation();
  const [reset] = authApi.useResetPasswordMutation();
  const form = useForm({
    resolver: zodResolver(schemaFor(mode)),
    defaultValues: { name: '', email: '', password: '', token: '' },
  });
  const hasEmail = [
    'login',
    'signup',
    'forgot-password',
    'request-verification',
  ].includes(mode);
  const hasPassword = ['login', 'signup', 'reset-password'].includes(mode);
  const hasToken = ['verify-email', 'reset-password'].includes(mode);
  const returnTo = safeReturnTo(search.get('returnTo'));
  if (mode === 'login' && session.user)
    return <Navigate replace to={returnTo} />;
  const copy = content[mode];
  return (
    <div className="auth-layout">
      <a className="skip-link" href="#main-content" tabIndex={0}>
        Skip to content
      </a>
      <aside className="auth-story" aria-label="TestStore account">
        <Brand />
        <div>
          <span className="auth-tag">Your TestStore account</span>
          <h2>
            Everything you need,
            <br />
            all in one place.
          </h2>
          <p>Discover your marketplace, closer to home.</p>
        </div>
        <p>Secure account access · Simple account recovery</p>
      </aside>
      <main id="main-content" tabIndex={-1} className="auth-main">
        <PageTitle title={copy.title} />
        <Link className="auth-close" to="/" aria-label="Return to storefront">
          ×
        </Link>
        <div className="auth-panel">
          <p className="eyebrow">
            {mode === 'login' ? 'Welcome back' : 'Your account'}
          </p>
          <h1>{copy.title}</h1>
          {session.notice && <p role="alert">{session.notice}</p>}
          <p className="auth-description">{copy.description}</p>
          {message ? (
            <div role="status" className="auth-success">
              <p>{message}</p>
              <Link to="/login">Back to sign in</Link>
              {mode === 'signup' && (
                <p>
                  <Link to="/verify-email">Enter verification token</Link>
                </p>
              )}
            </div>
          ) : (
            <form
              noValidate
              onSubmit={form.handleSubmit(async (values) => {
                setError('');
                try {
                  if (mode === 'login')
                    await session.login(loginSchema.parse(values));
                  if (mode === 'signup') {
                    await register(signupSchema.parse(values)).unwrap();
                    setMessage(
                      'Account created. Check your email for a verification token before signing in.',
                    );
                  }
                  if (mode === 'forgot-password') {
                    await forgot(emailBodySchema.parse(values)).unwrap();
                    setMessage(
                      'If an eligible account exists, a reset email has been requested.',
                    );
                  }
                  if (mode === 'request-verification') {
                    await requestVerification(
                      emailBodySchema.parse(values),
                    ).unwrap();
                    setMessage(
                      'If an eligible account exists, a verification email has been requested.',
                    );
                  }
                  if (mode === 'verify-email') {
                    await verify({
                      token: tokenSchema.parse(values.token),
                    }).unwrap();
                    setMessage('Email verified. You can now sign in.');
                  }
                  if (mode === 'reset-password') {
                    await reset(resetSchema.parse(values)).unwrap();
                    setMessage(
                      'Password reset. Sign in with your new password.',
                    );
                  }
                  form.reset();
                } catch (requestError) {
                  setError(authErrorMessage(requestError));
                }
              })}
            >
              {mode === 'signup' && (
                <Field
                  label="Full name"
                  autoComplete="name"
                  {...form.register('name')}
                  error={form.formState.errors.name?.message}
                />
              )}
              {hasEmail && (
                <Field
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  {...form.register('email')}
                  error={form.formState.errors.email?.message}
                />
              )}
              {hasToken && (
                <Field
                  label="Email token"
                  autoComplete="off"
                  spellCheck={false}
                  {...form.register('token')}
                  error={form.formState.errors.token?.message}
                />
              )}
              {hasPassword && (
                <div className="auth-password">
                  <Field
                    label={
                      mode === 'reset-password' ? 'New password' : 'Password'
                    }
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    aria-describedby="password-help"
                    {...form.register('password')}
                    error={form.formState.errors.password?.message}
                  />
                  <Button
                    variant="secondary"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? 'Hide password' : 'Show password'}
                  </Button>
                  <small id="password-help">Use 12–128 characters.</small>
                </div>
              )}
              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                aria-busy={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? 'Please wait…' : copy.button}
              </Button>
            </form>
          )}
          <nav className="auth-links" aria-label="Account help">
            {mode === 'login' && (
              <>
                <Link to="/forgot-password">Forgot password?</Link>
                <Link to="/request-verification">
                  Request verification email
                </Link>
                <p>
                  New to TestStore?{' '}
                  <Link to={`/signup?returnTo=${encodeURIComponent(returnTo)}`}>
                    Create account
                  </Link>
                </p>
              </>
            )}
            {mode === 'signup' && (
              <p>
                Already have an account?{' '}
                <Link to={`/login?returnTo=${encodeURIComponent(returnTo)}`}>
                  Sign in
                </Link>
              </p>
            )}
            {mode === 'forgot-password' && (
              <Link to="/reset-password">I have a reset token</Link>
            )}
            {mode === 'verify-email' && (
              <Link to="/request-verification">
                Request a new verification email
              </Link>
            )}
            {mode === 'reset-password' && (
              <Link to="/forgot-password">Request a new reset email</Link>
            )}
            {!['login', 'signup'].includes(mode) && (
              <Link to="/login">Back to sign in</Link>
            )}
            <Link className="auth-browse" to="/">
              Continue browsing
            </Link>
          </nav>
        </div>
      </main>
    </div>
  );
}
