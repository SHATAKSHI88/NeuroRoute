import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { user, authenticate } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authenticate(mode, email, password);
    } catch (err) {
      setError(
        err.status ? err.message : 'Cannot reach the server. It may be waking up, try again in a minute.'
      );
    } finally {
      setBusy(false);
    }
  }

  const short = touched && password.length > 0 && password.length < 8;

  const isLogin = mode === 'login';

  return (
    <main className="login">
      <section className="lg-brand">
        <div className="lg-logo">Neuro<span>Route</span></div>
        <div>
          <h1>{isLogin ? 'Welcome back to your documents.' : 'Start asking your documents.'}</h1>
          <p>Every answer cites its sources. Easy questions take a quick path, risky ones get more care.</p>
        </div>
      </section>

      <section className="lg-side">
        <div className="lg-form">
          <h2>{isLogin ? 'Log in' : 'Sign up'}</h2>
          <p className="lg-muted">{isLogin ? 'Enter your details to continue.' : 'Create an account to continue.'}</p>

          <form onSubmit={onSubmit}>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)} required />

            <label htmlFor="password">Password</label>
            <div className="lg-password">
              <input id="password" type={showPassword ? 'text' : 'password'} placeholder="••••••••" value={password}
                autoComplete={isLogin ? 'current-password' : 'new-password'} aria-invalid={short}
                onChange={(e) => setPassword(e.target.value)} onBlur={() => setTouched(true)} required />
              <button type="button" className="lg-eye" aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  {showPassword && <path d="M4 4l16 16" />}
                </svg>
              </button>
            </div>
            {short && <p className="lg-error">Use 8 to 72 characters.</p>}
            {error && <p className="lg-error" role="alert">{error}</p>}

            <button className="lg-submit" disabled={busy}>
              {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
            </button>
          </form>

          <p className="lg-muted lg-switch">
            {isLogin ? 'Don’t have an account? ' : 'Already registered? '}
            <button type="button" disabled={busy} onClick={() => { setMode(isLogin ? 'signup' : 'login'); setError(''); }}>
              {isLogin ? 'Sign up' : 'Log in'}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}