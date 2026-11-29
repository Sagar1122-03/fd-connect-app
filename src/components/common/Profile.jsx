import { useState } from 'react';
import { updateProfileName } from '../../lib/data';
import { requireSupabase } from '../../lib/supabase';
import { Field } from './Field';

const roleLabels = {
  user: 'FD Connect member',
  bank: 'Bank account',
  admin: 'Administrator',
};

function emailChangeErrorMessage(error) {
  const message = error.message || '';
  if (message.toLowerCase().includes('email') && message.toLowerCase().includes('rate limit')) {
    return 'Supabase has temporarily limited email delivery. Stop requesting changes, check your inbox and spam folder for an existing link, then try later or ask the project admin to configure SMTP email delivery.';
  }
  return `Could not change your email: ${message || 'Email update failed.'}`;
}

export function Profile({ session, bank, onProfileNameChange }) {
  const [name, setName] = useState(session.name || '');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const clearFeedback = () => {
    setError('');
    setNotice('');
  };

  const saveName = async (event) => {
    event.preventDefault();
    clearFeedback();
    setSavingName(true);
    try {
      const fullName = name.trim();
      await updateProfileName(fullName);
      setName(fullName);
      onProfileNameChange(fullName);
      setNotice('Your profile name has been updated.');
    } catch (saveError) {
      setError(`Could not update your profile: ${saveError.message}`);
    } finally {
      setSavingName(false);
    }
  };

  const changeEmail = async (event) => {
    event.preventDefault();
    clearFeedback();
    const email = newEmail.trim().toLowerCase();
    if (email === session.email?.toLowerCase()) {
      setError('Enter an email address different from your current one.');
      return;
    }

    setSavingEmail(true);
    try {
      const { error: updateError } = await requireSupabase().auth.updateUser({ email });
      if (updateError) throw updateError;
      setNewEmail('');
      setNotice('Check the confirmation email(s) to complete the change. Your current email stays active until confirmed; then sign in with the new address.');
    } catch (updateError) {
      setError(emailChangeErrorMessage(updateError));
    } finally {
      setSavingEmail(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    clearFeedback();
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error: updateError } = await requireSupabase().auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Your password has been updated.');
    } catch (updateError) {
      setError(`Could not update your password: ${updateError.message}`);
    } finally {
      setSavingPassword(false);
    }
  };

  const initials = (session.name || session.email || 'FD')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <section className="profile-page" aria-labelledby="profile-title">
      <header className="profile-heading">
        <div>
          <p className="profile-kicker">ACCOUNT SETTINGS</p>
          <h2 id="profile-title">My profile</h2>
          <p>Manage your personal information and keep your account secure.</p>
        </div>
      </header>

      <div className="profile-layout">
        <aside className="card profile-summary" aria-label="Account overview">
          <div className="profile-avatar" aria-hidden="true">{initials}</div>
          <h3>{session.name || 'FD Connect member'}</h3>
          <p className="mut">{session.email}</p>
          <span className="profile-role">{roleLabels[session.role] || 'FD Connect account'}</span>
          {bank && (
            <div className="profile-bank-summary">
              <span className="profile-summary__label">BANK</span>
              <strong>{bank.name}</strong>
              <span className="mut">Code: {bank.code}</span>
            </div>
          )}
        </aside>

        <div className="profile-settings">
          {error && <p className="err profile-feedback" role="alert">{error}</p>}
          {notice && <p className="profile-notice" role="status">{notice}</p>}

          <section className="card profile-card">
            <div className="profile-card__heading">
              <span className="profile-card__icon" aria-hidden="true">01</span>
              <div>
                <h3>Personal information</h3>
                <p className="mut">Update the name shown on your FD Connect account.</p>
              </div>
            </div>
            <form className="profile-form" onSubmit={saveName}>
              <Field label="Full name">
                <input
                  autoComplete="name"
                  required
                  minLength="2"
                  maxLength="100"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <button type="submit" className="btn" disabled={savingName}>
                {savingName ? 'Saving…' : 'Save changes'}
              </button>
            </form>
          </section>

          <section className="card profile-card">
            <div className="profile-card__heading">
              <span className="profile-card__icon" aria-hidden="true">02</span>
              <div>
                <h3>Email address</h3>
                <p className="mut">
                  Current sign-in email: {session.email}. Confirm the change from your inbox before using the new address.
                </p>
              </div>
            </div>
            <form className="profile-form" onSubmit={changeEmail}>
              <Field label="New email address">
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                  value={newEmail}
                  onChange={(event) => setNewEmail(event.target.value)}
                />
              </Field>
              <button type="submit" className="btn ghost" disabled={savingEmail}>
                {savingEmail ? 'Sending confirmation…' : 'Update email'}
              </button>
            </form>
          </section>

          <section className="card profile-card">
            <div className="profile-card__heading">
              <span className="profile-card__icon" aria-hidden="true">03</span>
              <div>
                <h3>Password & security</h3>
                <p className="mut">
                  Password changes take effect immediately. Your previous password will stop working once the update succeeds.
                </p>
              </div>
            </div>
            <form className="profile-form" onSubmit={changePassword}>
              <Field label="New password">
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength="8"
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </Field>
              <Field label="Confirm new password">
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength="8"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </Field>
              <button type="submit" className="btn" disabled={savingPassword}>
                {savingPassword ? 'Updating…' : 'Update password'}
              </button>
            </form>
          </section>

          {bank && (
            <section className="card profile-card profile-bank-details">
              <div className="profile-card__heading">
                <span className="profile-card__icon" aria-hidden="true">04</span>
                <div>
                  <h3>Bank details</h3>
                  <p className="mut">Official bank information linked to this account.</p>
                </div>
              </div>
              <dl>
                <div><dt>Bank name</dt><dd>{bank.name}</dd></div>
                <div><dt>Bank code</dt><dd>{bank.code}</dd></div>
              </dl>
              <p className="mut">To update official bank details, contact an FD Connect administrator.</p>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
