import { useState } from 'react';
import { requireSupabase } from '../../lib/supabase';
import { Field } from '../common/Field';

export function PasswordRecovery({ onComplete }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [updated, setUpdated] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } = await requireSupabase().auth.updateUser({ password });
      if (updateError) throw updateError;
      setUpdated(true);
    } catch (updateError) {
      setError(`Could not reset your password: ${updateError.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="password-recovery">
      <section className="card password-recovery__card">
        <p className="profile-kicker">ACCOUNT RECOVERY</p>
        <h2>Choose a new password</h2>
        <p className="mut">
          Set a new password for your FD Connect account. Use at least 8 characters.
        </p>
        {updated ? (
          <>
            <p className="profile-notice" role="status">Your password has been updated.</p>
            <button type="button" className="btn" onClick={onComplete}>
              Continue to dashboard
            </button>
          </>
        ) : (
          <form className="profile-form" onSubmit={submit}>
            <Field label="New password">
              <input
                type="password"
                autoComplete="new-password"
                minLength="8"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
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
            {error && <p className="err" role="alert">{error}</p>}
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Updating password…' : 'Set new password'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
