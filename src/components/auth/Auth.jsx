import { useState } from 'react';
import { requireSupabase } from '../../lib/supabase';
import { Field } from '../common/Field';

function authErrorMessage(error, fallback) {
  const message = error.message || '';
  const normalizedMessage = message.toLowerCase();
  if (normalizedMessage.includes('email') && normalizedMessage.includes('rate limit')) {
    return 'Supabase has temporarily limited email delivery. Stop requesting links, check your inbox and spam folder for an existing one, then try later or ask the project admin to configure SMTP email delivery.';
  }
  if (
    normalizedMessage.includes('redirect')
    && (normalizedMessage.includes('not allowed') || normalizedMessage.includes('allowlist'))
  ) {
    return 'Supabase rejected the email redirect URL. Add this app origin to Authentication → URL Configuration → Redirect URLs, then try again.';
  }
  if (normalizedMessage.includes('already registered')) {
    return 'This address may already have an account. Try signing in or use “Forgot password?” to recover access.';
  }
  if (normalizedMessage.includes('invalid login credentials')) {
    return 'Email or password is incorrect. If you recently changed your email, confirm it first and use the new address. Use your latest password or choose “Forgot password?”.';
  }
  return message || fallback;
}

export function Auth() {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', pass: '', confirmPass: '' });
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState('');

  const set = (key) => (event) => {
    setF((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setErr('');
    setNotice('');
    if (mode === 'signup' && f.pass !== f.confirmPass) {
      setErr('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const client = requireSupabase();
      if (mode === 'recovery') {
        const { error } = await client.auth.resetPasswordForEmail(
          f.email.trim().toLowerCase(),
          { redirectTo: window.location.origin }
        );
        if (error) throw error;
        setNotice('If an account exists for that email, a password reset link is on its way.');
      } else if (mode === 'signup') {
        const email = f.email.trim().toLowerCase();
        const { data, error } = await client.auth.signUp({
          email,
          password: f.pass,
          options: {
            data: { full_name: f.name.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (data.session) {
          const { error: signOutError } = await client.auth.signOut();
          if (signOutError) throw signOutError;
          setF((current) => ({ ...current, name: '', pass: '', confirmPass: '' }));
          setMode('login');
          setPendingConfirmationEmail('');
          setNotice('Account created successfully. Sign in with your new email and password.');
        } else {
          setPendingConfirmationEmail(email);
          setNotice(`Check ${email} for a confirmation link. If an account already uses this address, sign in or reset its password instead. Otherwise, check spam and email delivery settings.`);
        }
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: f.email.trim().toLowerCase(),
          password: f.pass,
        });
        if (error) throw error;
      }
    } catch (authError) {
      setErr(authErrorMessage(authError, 'Authentication failed.'));
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!pendingConfirmationEmail) return;
    setErr('');
    setNotice('');
    setBusy(true);
    try {
      const { error } = await requireSupabase().auth.resend({
        type: 'signup',
        email: pendingConfirmationEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setNotice(`If confirmation is still pending, a new link was sent to ${pendingConfirmationEmail}. Check spam or junk folders too.`);
    } catch (resendError) {
      setErr(authErrorMessage(resendError, 'Could not resend the confirmation email.'));
    } finally {
      setBusy(false);
    }
  };

  const googleLogin = async () => {
    setErr('');
    setNotice('');
    setBusy(true);
    try {
      const { error } = await requireSupabase().auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (authError) {
      const message = authError.message || '';
      setErr(message.includes('provider is not enabled')
        ? 'Google sign-in is not enabled in Supabase Auth. Enable the Google provider and configure its OAuth client credentials.'
        : message || 'Google sign-in failed.');
      setBusy(false);
    }
  };

  const isSignup = mode === 'signup';
  const isRecovery = mode === 'recovery';

  return (
    <main className="auth-page">
      <section className="auth-showcase" aria-label="About FD Connect">
        <a className="auth-brand" href="/" aria-label="FD Connect home">
          <span className="auth-brand__mark" aria-hidden="true">FD</span>
          <span className="auth-brand__name">
            FD Connect
            <small>Fixed deposits, made clearer.</small>
          </span>
        </a>

        <div className="auth-showcase__body">
          <p className="auth-eyebrow">A smarter way to save</p>
          <h1>Find a fixed deposit that feels right.</h1>
          <p className="auth-showcase__description">
            Compare plans, explore your options, and connect with banks — all in one place.
          </p>

          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview__top">
              <span className="auth-preview__icon">↗</span>
              <span>
                <strong>Your next step, made simple</strong>
                <small>Clarity for every savings decision</small>
              </span>
              <span className="auth-preview__spark">✳</span>
            </div>
            <div className="auth-preview__line">
              <span />
              <span />
              <span />
            </div>
            <div className="auth-preview__labels">
              <span>Explore</span>
              <span>Compare</span>
              <span>Connect</span>
            </div>
          </div>
        </div>

        <p className="auth-showcase__foot">Make your money decisions with confidence.</p>
        <span className="auth-showcase__orb auth-showcase__orb--one" aria-hidden="true" />
        <span className="auth-showcase__orb auth-showcase__orb--two" aria-hidden="true" />
      </section>

      <section className="auth-panel" aria-label="Account access">
        <div className="auth-card">
          <p className="auth-card__eyebrow">
            {isRecovery ? 'ACCOUNT RECOVERY' : isSignup ? 'GET STARTED' : 'WELCOME BACK'}
          </p>
          <h2>
            {isRecovery
              ? 'Reset your password'
              : isSignup ? 'Create your account' : 'Sign in to FD Connect'}
          </h2>
          <p className="auth-card__intro">
            {isRecovery
              ? 'Enter your account email and we’ll send you a secure reset link.'
              : isSignup
                ? 'Join FD Connect and start exploring your options.'
                : 'Access your account to continue where you left off.'}
          </p>

          {!isRecovery && (
            <button
              type="button"
              className="auth-google"
              onClick={googleLogin}
              disabled={busy}
            >
              <svg aria-hidden="true" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.62 5.91c4.45-4.11 7.15-10.16 7.15-17.56Z" />
                <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.55 2.56 10.78l7.97-6.19Z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.45-4.84 2.3-8.28 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
              </svg>
              <span>Continue with Google</span>
            </button>
          )}
          {!isRecovery && (
            <p className="auth-google-note">
              Use Google to create an account or sign in without an email confirmation link.
            </p>
          )}

          {!isRecovery && (
            <div className="auth-divider"><span>or continue with email</span></div>
          )}

          <form className="auth-form" onSubmit={submit}>
            {isSignup && (
              <Field label="Full name">
                <input
                  className="auth-input"
                  autoComplete="name"
                  placeholder="Your name"
                  required
                  value={f.name}
                  onChange={set('name')}
                />
              </Field>
            )}
            <Field label="Email address">
              <input
                className="auth-input"
                autoComplete="email"
                type="email"
                placeholder="you@example.com"
                required
                value={f.email}
                onChange={(event) => {
                  set('email')(event);
                  setPendingConfirmationEmail('');
                }}
              />
            </Field>
            {!isRecovery && (
              <Field label="Password">
                <input
                  className="auth-input"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  type="password"
                  minLength="6"
                  placeholder={isSignup ? 'At least 6 characters' : 'Enter your password'}
                  required
                  value={f.pass}
                  onChange={set('pass')}
                />
              </Field>
            )}
            {isSignup && (
              <Field label="Confirm password">
                <input
                  className="auth-input"
                  autoComplete="new-password"
                  type="password"
                  minLength="6"
                  placeholder="Re-enter your password"
                  required
                  value={f.confirmPass}
                  onChange={set('confirmPass')}
                />
              </Field>
            )}

            {err && <p className="err auth-message" role="alert">{err}</p>}
            {notice && <p className="mut auth-message" role="status">{notice}</p>}

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy
                ? (isRecovery ? 'Sending link…' : isSignup ? 'Creating account…' : 'Signing in…')
                : (isRecovery ? 'Send reset link' : isSignup ? 'Create account' : 'Sign in')}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>

          {pendingConfirmationEmail && (
            <>
              <button
                type="button"
                className="auth-resend"
                onClick={resendConfirmation}
                disabled={busy}
              >
                Resend confirmation to {pendingConfirmationEmail}
              </button>
              <div className="auth-existing-account">
                <span>Already have access to this email?</span>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setPendingConfirmationEmail('');
                      setNotice('');
                      setErr('');
                    }}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('recovery');
                      setPendingConfirmationEmail('');
                      setNotice('');
                      setErr('');
                    }}
                  >
                    Reset password
                  </button>
                </div>
              </div>
            </>
          )}

          {mode === 'login' && (
            <button
              type="button"
              className="auth-forgot"
              onClick={() => {
                setMode('recovery');
                setErr('');
                setNotice('');
                setPendingConfirmationEmail('');
              }}
            >
              Forgot password?
            </button>
          )}

          <p className="auth-switch">
            {isRecovery
              ? 'Remembered your password?'
              : isSignup ? 'Already have an account?' : 'New to FD Connect?'}
            {' '}
            <button
              type="button"
              onClick={() => {
                setMode(isRecovery || isSignup ? 'login' : 'signup');
                setErr('');
                setNotice('');
                setPendingConfirmationEmail('');
              }}
            >
              {isRecovery || isSignup ? 'Sign in' : 'Create an account'}
            </button>
          </p>

          <p className="auth-team-note">
            Bank and admin accounts can sign in here with their provisioned credentials.
            You’ll be taken to the right dashboard automatically.
          </p>
        </div>
      </section>
    </main>
  );
}
