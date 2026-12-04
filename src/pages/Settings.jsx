import { useState } from 'react';
import { supabase, LOGIN_EMAIL } from '../supabase';

export default function Settings({ autoLock, setAutoLock, onLock }) {
  return (
    <div className="page narrow">
      <div className="grid-2">
        <ChangePin />
        <section className="card">
          <div className="card-head"><h2>Security</h2></div>
          <div className="summary-rows">
            <div className="summary-row">
              <span>Lock automatically after</span>
              <select
                className="input"
                value={autoLock}
                onChange={(e) => {
                  localStorage.setItem('autoLockMinutes', e.target.value);
                  setAutoLock(Number(e.target.value));
                }}
              >
                <option value={2}>2 minutes</option>
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={0}>Never</option>
              </select>
            </div>
            <div className="summary-row"><span>Signed in as</span><b className="small">{LOGIN_EMAIL}</b></div>
          </div>
          <p className="muted small">The app asks for the PIN every time it is opened. Only a signed-in user can read the data.</p>
          <button className="btn ghost" onClick={onLock}>Lock now</button>
        </section>
      </div>
    </div>
  );
}

function ChangePin() {
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function changePin(e) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin1)) return setMsg('PIN must be exactly 6 digits.');
    if (pin1 !== pin2) return setMsg('The two PINs do not match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pin1 });
    setBusy(false);
    if (error) return setMsg(error.message);
    setPin1('');
    setPin2('');
    localStorage.setItem('lockMode', 'pin');
    return setMsg('PIN set. Next time, unlock with the keypad. Your old password no longer works.');
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Change PIN</h2></div>
      <form className="entry-form" onSubmit={changePin}>
        <input className="input" type="password" inputMode="numeric" maxLength={6} placeholder="New 6-digit PIN" value={pin1} onChange={(e) => setPin1(e.target.value.replace(/\D/g, ''))} />
        <input className="input" type="password" inputMode="numeric" maxLength={6} placeholder="Type it again" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} />
        {msg && <div className="form-saved">{msg}</div>}
        <div className="form-actions"><span className="grow" /><button className="btn primary" disabled={busy}>Change PIN</button></div>
      </form>
    </section>
  );
}
