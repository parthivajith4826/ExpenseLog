import { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Lock, WifiOff } from 'lucide-react';
import { supabase, startDemo, LOGIN_EMAIL } from '../supabase';
import { DEMO_CODE } from '../demo';
import { errorKind } from '../errors';

const PIN_LENGTH = 6;
const MAX_TRIES = 5; // then wait
const WAIT_SECONDS = 30;

const REASONS = {
  idle: 'Locked for safety: no activity for a while.',
  session: 'Your sign-in ran out. Unlock again to carry on.',
};

export default function PinLock({ onUnlock, reason }) {
  const [mode, setMode] = useState(() => localStorage.getItem('lockMode') || 'pin'); // 'pin' | 'password'
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  // wrong tries are counted across reloads, so the wait can't be skipped by refreshing
  const [waitUntil, setWaitUntil] = useState(() => Number(localStorage.getItem('pinWaitUntil') || 0));
  const [now, setNow] = useState(Date.now());
  const waitLeft = Math.max(0, Math.ceil((waitUntil - now) / 1000));

  useEffect(() => {
    if (!waitLeft) return undefined;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [waitLeft]);

  const openDemo = useCallback(() => {
    startDemo();
    onUnlock({ demo: true });
  }, [onUnlock]);
  const typed = useRef(''); // letters typed on a keyboard while the keypad is shown

  const signIn = useCallback(async (secret) => {
    if (secret.trim().toLowerCase() === DEMO_CODE) {
      openDemo();
      return;
    }
    setBusy(true);
    setError('');
    setOffline(false);
    let res;
    try {
      res = await supabase.auth.signInWithPassword({ email: LOGIN_EMAIL, password: secret });
    } catch (e) {
      res = { error: e };
    }
    const err = res.error;
    if (!err) {
      localStorage.removeItem('pinTries');
      localStorage.removeItem('pinWaitUntil');
      onUnlock(res.data.session);
      return;
    }
    setBusy(false);
    setPin('');
    setPassword('');
    const kind = errorKind(err);
    if (kind === 'offline' || kind === 'unreachable') {
      setOffline(true);
      setError(kind === 'offline' ? "You're offline. Connect to the internet to unlock." : "Can't reach the database. It may be paused in Supabase.");
      return;
    }
    if (/invalid/i.test(err.message)) {
      const tries = Number(localStorage.getItem('pinTries') || 0) + 1;
      if (tries >= MAX_TRIES) {
        const until = Date.now() + WAIT_SECONDS * 1000;
        localStorage.setItem('pinWaitUntil', String(until));
        localStorage.setItem('pinTries', '0');
        setWaitUntil(until);
        setNow(Date.now());
        setError('');
      } else {
        localStorage.setItem('pinTries', String(tries));
        const left = MAX_TRIES - tries;
        setError(`Wrong ${mode === 'pin' ? 'PIN' : 'password'}. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
      }
    } else if (/rate limit|too many/i.test(err.message)) {
      setError('Too many tries. Wait a minute, then try again.');
    } else {
      setError(err.message);
    }
  }, [mode, onUnlock, openDemo]);

  const press = useCallback((d) => {
    setError('');
    setPin((p) => (p.length < PIN_LENGTH ? p + d : p));
  }, []);
  const blocked = busy || waitLeft > 0;
  const back = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  useEffect(() => {
    if (mode === 'pin' && pin.length === PIN_LENGTH && !blocked) signIn(pin);
  }, [mode, pin, blocked, signIn]);

  useEffect(() => {
    if (mode !== 'pin') return undefined;
    const onKey = (e) => {
      if (blocked) return;
      if (/^[a-z]$/i.test(e.key)) {
        typed.current = (typed.current + e.key.toLowerCase()).slice(-DEMO_CODE.length);
        if (typed.current === DEMO_CODE) openDemo();
        return;
      }
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, press, back, blocked, openDemo]);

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
        {REASONS[reason] && <p className="lock-reason">{REASONS[reason]}</p>}
        {waitLeft > 0 && (
          <div className="lock-wait" role="alert">
            <b>Too many wrong tries</b>
            <span>Try again in {waitLeft} s. Forgot it? Reset the password in Supabase → Authentication → Users.</span>
          </div>
        )}
        {offline && <div className="lock-offline"><WifiOff size={15} /> {error}</div>}

        {mode === 'pin' ? (
          <>
            <p className="muted">Enter your 6-digit PIN</p>
            <div className="pin-dots">
              {Array.from({ length: PIN_LENGTH }, (_, i) => (
                <span key={i} className={i < pin.length ? 'filled' : ''} />
              ))}
            </div>
            <div className="pin-error" role="status">{busy ? 'Checking…' : offline ? '' : error}</div>
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button key={d} onClick={() => press(d)} disabled={blocked}>{d}</button>
              ))}
              <span />
              <button onClick={() => press('0')} disabled={blocked}>0</button>
              <button onClick={back} disabled={blocked} aria-label="Delete"><Delete size={20} /></button>
            </div>
          </>
        ) : (
          <form
            className="password-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (password && !blocked) signIn(password);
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
            <div className="pin-error" role="status">{busy ? 'Checking…' : offline ? '' : error}</div>
            <button className="btn primary" disabled={blocked || !password}>Unlock</button>
          </form>
        )}

        <button className="link-btn" onClick={switchMode} disabled={busy}>
          {mode === 'pin' ? 'Use password instead' : 'Use PIN instead'}
        </button>
      </div>
    </div>
  );
}
