const roleLabels = {
  user: 'FD Connect member',
  bank: 'Bank account',
  admin: 'Administrator',
};

export function Profile({ session, bank }) {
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
          <p className="profile-kicker">ACCOUNT PROFILE</p>
          <h2 id="profile-title">My profile</h2>
          <p>View your account information.</p>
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
          <section className="card profile-card profile-bank-details">
            <div className="profile-card__heading">
              <span className="profile-card__icon" aria-hidden="true">01</span>
              <div>
                <h3>Personal information</h3>
                <p className="mut">Account details registered in FD Connect.</p>
              </div>
            </div>
            <dl>
              <div><dt>Full name</dt><dd>{session.name || 'Not provided'}</dd></div>
              <div><dt>Email address</dt><dd>{session.email || 'Not provided'}</dd></div>
              <div><dt>Role</dt><dd>{roleLabels[session.role] || 'FD Connect account'}</dd></div>
            </dl>
          </section>

          {bank && (
            <section className="card profile-card profile-bank-details">
              <div className="profile-card__heading">
                <span className="profile-card__icon" aria-hidden="true">02</span>
                <div>
                  <h3>Bank details</h3>
                  <p className="mut">Official bank information linked to this account.</p>
                </div>
              </div>
              <dl>
                <div><dt>Bank name</dt><dd>{bank.name}</dd></div>
                <div><dt>Bank code</dt><dd>{bank.code}</dd></div>
              </dl>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
