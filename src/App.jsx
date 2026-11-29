import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { Auth } from './components/auth/Auth';
import { PasswordRecovery } from './components/auth/PasswordRecovery';
import { BankDashboard } from './components/bank/BankDashboard';
import { UserDashboard } from './components/user/UserDashboard';
import { emptyDb, getSessionContext, loadDb } from './lib/data';
import { isSupabaseConfigured, requireSupabase } from './lib/supabase';

export default function App() {
  const [db, setDb] = useState(emptyDb);
  const [sess, setSess] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [loadingRole, setLoadingRole] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const authSequence = useRef(0);

  const refreshDb = useCallback(async (role) => {
    const nextDb = await loadDb(role);
    setDb(nextDb);
  }, []);

  const updateSessionName = useCallback((name) => {
    setSess((current) => current ? { ...current, name } : current);
  }, []);

  const loadSession = useCallback(async (user, sequence) => {
    if (sequence !== authSequence.current) return;
    if (!user) {
      setSess(null);
      setDb(emptyDb);
      setLoadingRole(null);
      setLoading(false);
      return;
    }
    try {
      const context = await getSessionContext(user);
      if (sequence !== authSequence.current) return;
      setLoadingRole(context.role);
      const nextDb = await loadDb(context.role);
      if (sequence !== authSequence.current) return;
      setSess(context);
      setDb(nextDb);
      setError('');
    } catch (loadError) {
      if (sequence !== authSequence.current) return;
      setSess(null);
      setDb(emptyDb);
      setLoadingRole(null);
      const message = loadError.message || '';
      setError(message.includes('PGRST205') || message.includes('Could not find the table')
        ? 'Supabase database schema is not installed. Apply the migration in SUPABASE_SETUP.md, then try logging in again.'
        : `Could not load your account: ${message}`);
    } finally {
      if (sequence === authSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const client = requireSupabase();
    let active = true;
    const handleAuth = (user, sequence) => {
      if (active && sequence === authSequence.current) {
        return loadSession(user, sequence);
      }
      return undefined;
    };

    const initialSequence = authSequence.current;
    client.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      return handleAuth(data.session?.user ?? null, initialSequence);
    }).catch((sessionError) => {
      if (active && initialSequence === authSequence.current) {
        setError(`Could not restore your session: ${sessionError.message}`);
        setLoading(false);
      }
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      const sequence = ++authSequence.current;
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_IN' && session?.user) setLoading(true);
      window.setTimeout(() => {
        void handleAuth(session?.user ?? null, sequence);
      }, 0);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadSession]);

  const toast = (message) => {
    setMsg(message);
    window.setTimeout(() => setMsg(''), 2600);
  };

  const logout = async () => {
    try {
      const { error: signOutError } = await requireSupabase().auth.signOut();
      if (signOutError) throw signOutError;
      setError('');
    } catch (signOutError) {
      setError(`Could not log out: ${signOutError.message}`);
    }
  };

  const label = sess?.role === 'admin'
    ? 'Admin panel'
    : sess?.role === 'bank'
      ? 'Bank panel'
      : 'User panel';

  if (!isSupabaseConfigured) {
    return (
      <main>
        <h1>Supabase configuration required</h1>
        <p className="err">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local, then restart the dev server.</p>
      </main>
    );
  }

  if (loading) {
    const roleName = loadingRole === 'admin'
      ? 'admin'
      : loadingRole === 'bank'
        ? 'bank'
        : loadingRole === 'user'
          ? 'user'
          : '';

    return (
      <main className="dashboard-loading" aria-busy="true">
        <section className="dashboard-loading__card" role="status" aria-live="polite">
          <div className="dashboard-loading__brand">
            <span className="dashboard-loading__brand-mark" aria-hidden="true">FD</span>
            <span>
              FD Connect
              <small>Fixed deposits, made clearer.</small>
            </span>
          </div>

          <div className="dashboard-loading__visual" aria-hidden="true">
            <span className="dashboard-loading__ring dashboard-loading__ring--outer" />
            <span className="dashboard-loading__ring dashboard-loading__ring--inner" />
            <span className="dashboard-loading__spark dashboard-loading__spark--one" />
            <span className="dashboard-loading__spark dashboard-loading__spark--two" />
            <span className="dashboard-loading__mark">FD</span>
          </div>

          <p className="dashboard-loading__eyebrow">
            {roleName ? `${roleName} workspace` : 'Secure connection'}
          </p>
          <h1>
            {roleName ? `Opening your ${roleName} dashboard` : 'Getting things ready'}
          </h1>
          <p className="dashboard-loading__message">
            Securely loading your profile and account information.
          </p>
          <div className="dashboard-loading__progress" aria-hidden="true">
            <span />
          </div>
          <p className="dashboard-loading__hint">This will only take a moment</p>
        </section>
      </main>
    );
  }

  return (
    <div>
      {sess && (
        <header className="top">
          <div className="brand">
            FD Connect<small>{label}</small>
          </div>
          <button className="btn ghost" onClick={logout}>Log out</button>
        </header>
      )}

      {error && <p className="err" role="alert">{error}</p>}

      {passwordRecovery && sess ? (
        <PasswordRecovery onComplete={() => setPasswordRecovery(false)} />
      ) : !sess ? (
        <Auth />
      ) : sess.role === 'admin' ? (
        <AdminDashboard
          db={db}
          refreshDb={() => refreshDb(sess.role)}
          sess={sess}
          onProfileNameChange={updateSessionName}
          toast={toast}
        />
      ) : sess.role === 'bank' ? (
        <BankDashboard
          db={db}
          refreshDb={() => refreshDb(sess.role)}
          sess={sess}
          onProfileNameChange={updateSessionName}
          toast={toast}
        />
      ) : (
        <UserDashboard
          db={db}
          refreshDb={() => refreshDb(sess.role)}
          sess={sess}
          onProfileNameChange={updateSessionName}
          toast={toast}
        />
      )}

      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
