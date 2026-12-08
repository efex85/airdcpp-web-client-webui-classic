import { useEffect, useState } from 'react';
import { load, save } from '../lib/storage';
import { ssoLoginUrl } from '../lib/sso';
import { useApp } from '../store/app';
import { cancelResume, login } from '../store/session';

/** How long signing in with a saved login may take before the form is offered */
const OFFER_FORM_AFTER = 5000;

/** Shown instead of the form while a saved login is used. Without any fields, password managers stay quiet. */
export const SigningIn = () => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), OFFER_FORM_AFTER);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className="login">
      <div className="login-box">
        <h1 className="dialog-title">AirDC++ Classic</h1>
        <div className="dialog-body">
          <p role="status">Signing in…</p>
          {slow && <p className="muted">This takes longer than usual. The client may not be reachable.</p>}
        </div>
        {slow && (
          <div className="dialog-buttons">
            <button type="button" onClick={cancelResume}>
              Show the login page
            </button>
          </div>
        )}
      </div>
    </main>
  );
};

export const Login = () => {
  const connecting = useApp((s) => s.connection !== 'login');
  const error = useApp((s) => s.loginError);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(() => load('remember', false));
  const info = useApp((s) => s.authInfo);
  const passwords = info?.passwords ?? true;
  const sso = info ? ssoLoginUrl(info, `${window.location.origin}${window.location.pathname}`) : null;

  // The form isn't shown until the server has told which ways of signing in it offers. Otherwise a password form that
  // isn't going to stay would flash up, and the password manager of the browser would offer saved logins for it
  if (!info) {
    return (
      <main className="login">
        <div className="login-box">
          <h1 className="dialog-title">AirDC++ Classic</h1>
          <div className="dialog-body">
            <p className="muted">Loading…</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="login">
      <form
        className="login-box"
        onSubmit={(e) => {
          e.preventDefault();
          void login(username, password, remember);
        }}
      >
        <h1 className="dialog-title">AirDC++ Classic</h1>
        <div className="dialog-body">
          {passwords && (
            <>
              <label className="field">
                <span>Username</span>
                <input
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoFocus={!sso}
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </>
          )}
          <label className="check-field">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Keep me logged in
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="dialog-buttons">
          {sso && (
            <a
              className="button"
              href={sso}
              aria-disabled={connecting}
              onClick={() => save('remember', remember)}
            >
              Sign in with SSO
            </a>
          )}
          {passwords && (
            <button type="submit" disabled={connecting}>
              {connecting ? 'Connecting…' : 'Log in'}
            </button>
          )}
        </div>
      </form>
    </main>
  );
};
