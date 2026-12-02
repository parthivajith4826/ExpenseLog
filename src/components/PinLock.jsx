import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { supabase, LOGIN_EMAIL } from '../supabase';

const PIN_LENGTH = 6;

export default function PinLock({ onUnlock }) {
  const [mode, setMode] = useState(() => localStorage.getItem('lockMode') || 'pin'); // 'pin' | 'password'
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = useCallback(async (secret) => {
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.auth.signInWithPassword({ email: LOGIN_EMAIL, password: secret });
    if (err) {
      setBusy(false);
      setError(/invalid/i.test(err.message) ? `Wrong ${mode === 'pin' ? 'PIN' : 'password'}, try again` : err.message);
      setPin('');
      setPassword('');
    } else {
      onUnlock(data.session);
    }
  }, [mode, onUnlock]);

  const press = useCallback((d) => {
    setError('');
    setPin((p) => (p.length < PIN_LENGTH ? p + d : p));
  }, []);
  const back = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  useEffect(() => {
    if (mode === 'pin' && pin.length === PIN_LENGTH && !busy) signIn(pin);
  }, [mode, pin, busy, signIn]);

  useEffect(() => {
    if (mode !== 'pin') return undefined;
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, press, back]);

  function switchMode() {
    const next = mode === 'pin' ? 'password' : 'pin';
    localStorage.setItem('lockMode', next);
    setMode(next);
    setError('');
    setPin('');
    setPassword('');
  }

  return (
    <div className="center-screen lock-screen">
      <div className={`card lock-card ${error ? 'shake' : ''}`}>
        <div className="lock-icon"><Lock size={22} /></div>
        <h2>Expense Log</h2>

        {mode === 'pin' ? (
          <>
            <p className="muted">Enter your 6-digit PIN</p>
            <div className="pin-dots">
              {Array.from({ length: PIN_LENGTH }, (_, i) => (
                <span key={i} className={i < pin.length ? 'filled' : ''} />
              ))}
            </div>
            <div className="pin-error">{busy ? 'Checking…' : error}</div>
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button key={d} onClick={() => press(d)} disabled={busy}>{d}</button>
              ))}
              <span />
              <button onClick={() => press('0')} disabled={busy}>0</button>
              <button onClick={back} disabled={busy} aria-label="Delete"><Delete size={20} /></button>
            </div>
          </>
        ) : (
          <form
            className="password-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (password) signIn(password);
            }}
          >
            <p className="muted">Enter your password</p>
            <input
              className="input"
              type="password"
              autoFocus
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(''); }}
            />
            <div className="pin-error">{busy ? 'Checking…' : error}</div>
            <button className="btn primary" disabled={busy || !password}>Unlock</button>
          </form>
        )}

        <button className="link-btn" onClick={switchMode} disabled={busy}>
          {mode === 'pin' ? 'Use password instead' : 'Use PIN instead'}
        </button>
      </div>
    </div>
  );
}
