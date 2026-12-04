import { useEffect, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { supabase, LOGIN_EMAIL, SUPABASE_URL, SUPABASE_KEY } from '../supabase';
import { Segmented } from '../components/ui';

const ENDPOINT = `${SUPABASE_URL}/rest/v1/rpc/ingest_sms`;

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export default function Settings({ autoLock, setAutoLock, onLock, api }) {
  return (
    <div className="page narrow">
      <BankSms api={api} />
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

function CopyField({ label, value }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy-field">
      <span className="muted small">{label}</span>
      <code>{value}</code>
      <button
        className="icon-btn"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
        aria-label={`Copy ${label}`}
      >
        {done ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

function BankSms({ api }) {
  const [ready, setReady] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('smsToken') || '');
  const [phone, setPhone] = useState('android');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc('sms_link_ready').then(({ data, error }) => setReady(error ? false : Boolean(data)));
  }, []);

  async function createLink() {
    if (ready && !window.confirm('Make a new link? A phone that uses the old one will stop sending until you update it.')) return;
    setBusy(true);
    setMsg('');
    const t = newToken();
    const { error } = await supabase.rpc('set_sms_token', { p_token: t });
    setBusy(false);
    if (error) return setMsg(`Could not save: ${error.message}. Did you run the database update (002_accounts_and_auto_entry.sql)?`);
    localStorage.setItem('smsToken', t);
    setToken(t);
    setReady(true);
    return setMsg('Link ready. Now set up your phone with the steps below.');
  }

  async function sendTest() {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'x-sms-token': token, 'Content-Type': 'text/plain' },
        body: 'TEST: Rs.1.00 debited from A/c XX0000 on ' + new Date().toLocaleDateString('en-GB').replace(/\//g, '-') + ' to VPA test@upi. This is a test from Expense Log.',
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      await api.inbox.refresh();
      setMsg('Test message received. Open "Auto add" to see it (then press Ignore).');
    } catch (e) {
      setMsg(`Test failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Bank SMS → added automatically</h2>
        {ready && <span className="pill green">Link is set up</span>}
      </div>
      <p className="muted small">
        A web page can't read your SMS directly, so a small free automation app on your phone forwards only your
        bank's messages here. They wait in <b>Auto add</b>, where you pick the account and type the note. Nothing is added without you.
      </p>

      {!token ? (
        <button className="btn primary" onClick={createLink} disabled={busy}>{ready ? 'Make a new link' : 'Create my phone link'}</button>
      ) : (
        <>
          <div className="copy-fields">
            <CopyField label="URL" value={ENDPOINT} />
            <CopyField label="Header: apikey" value={SUPABASE_KEY} />
            <CopyField label="Header: x-sms-token" value={token} />
            <CopyField label="Header: Content-Type" value="text/plain" />
          </div>
          <div className="form-row">
            <button className="btn ghost sm" onClick={sendTest} disabled={busy}>Send a test message</button>
            <button className="btn ghost sm" onClick={createLink} disabled={busy}>Make a new link</button>
          </div>

          <Segmented small options={[['android', 'Android phone'], ['iphone', 'iPhone']]} value={phone} onChange={setPhone} />
          {phone === 'android' ? (
            <ol className="steps">
              <li>Install <b>MacroDroid</b> from the Play Store (free) and open it.</li>
              <li>Tap <b>Add Macro</b>. Under <b>Triggers</b> choose <b>SMS Received</b>, keep <b>Any number</b>, set content to <b>Contains</b> and type <code>debited</code>. Allow SMS permission.</li>
              <li>Under <b>Actions</b> choose <b>Connectivity → HTTP Request</b>.
                <ul>
                  <li>Method <b>POST</b>, URL: paste the URL above.</li>
                  <li>Body / content type <b>text/plain</b>; for the body, insert the magic text <b>SMS message</b>.</li>
                  <li>Add the headers <code>apikey</code> and <code>x-sms-token</code> with the values above.</li>
                </ul>
              </li>
              <li>Save the macro. Then copy it (⋮ → <b>Clone</b>) and change <code>debited</code> to <code>credited</code>, so money received comes too.</li>
              <li>Done. Only messages containing those words are sent, never your personal chats.</li>
            </ol>
          ) : (
            <ol className="steps">
              <li>Open the <b>Shortcuts</b> app → <b>Automation</b> → <b>+</b> → <b>Message</b>.</li>
              <li>Set <b>Message Contains</b> to <code>debited</code>, choose <b>Run Immediately</b>, tap <b>Next</b> → <b>New Blank Automation</b>.</li>
              <li>Add the action <b>Get Contents of URL</b>: paste the URL above, tap <b>›</b>, Method <b>POST</b>.
                <ul>
                  <li>Headers: <code>apikey</code>, <code>x-sms-token</code> and <code>Content-Type</code> = <code>text/plain</code> with the values above.</li>
                  <li>Request Body: <b>File</b>, then pick the <b>Shortcut Input</b> (the message).</li>
                </ul>
              </li>
              <li>Make a second automation the same way with <code>credited</code>.</li>
            </ol>
          )}
        </>
      )}
      {msg && <div className="form-saved">{msg}</div>}
      <p className="muted small">
        Not using automation? You can also share or paste any bank SMS, or add a payment screenshot, on the <b>Auto add</b> page.
      </p>
    </section>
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
