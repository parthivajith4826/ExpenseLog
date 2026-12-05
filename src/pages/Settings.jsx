import { useMemo, useState } from 'react';
import { Trash2, Wand2 } from 'lucide-react';
import { supabase, isDemo, LOGIN_EMAIL } from '../supabase';
import { ACCOUNT_COLORS, guessCategory, learnCategories, nextColor } from '../utils';
import { friendlyMessage } from '../errors';

export default function Settings({ txs, categories, api, needsCategories, autoLock, setAutoLock, onLock, canEdit }) {
  return (
    <div className="page narrow">
      {!needsCategories && <Categories txs={txs} categories={categories} api={api} canEdit={canEdit} />}
      <div className="grid-2">
        {!isDemo && <ChangePin />}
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
            <div className="summary-row"><span>Signed in as</span><b className="small">{isDemo ? 'Demo' : LOGIN_EMAIL}</b></div>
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

function Categories({ txs, categories, api, canEdit }) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [colorFor, setColorFor] = useState(null); // category whose colour picker is open

  const used = useMemo(() => {
    const m = {};
    for (const t of txs) if (t.category_id) m[t.category_id] = (m[t.category_id] || 0) + 1;
    return m;
  }, [txs]);

  // spending entries with a note but no category, and the category each would get
  const guesses = useMemo(() => {
    const learned = learnCategories(txs);
    return txs
      .filter((t) => t.type === 'out' && !t.category_id && t.note)
      .map((t) => [t.id, guessCategory(t.note, categories, learned)])
      .filter(([, c]) => c);
  }, [txs, categories]);
  const withoutCategory = txs.filter((t) => t.type === 'out' && !t.category_id).length;

  async function run(fn) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const add = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (categories.some((c) => c.name.toLowerCase() === n.toLowerCase())) return setMsg(`"${n}" is already there.`);
    run(async () => {
      await api.categories.add({ name: n, color: nextColor(categories), sort_order: categories.length + 1 });
      setName('');
    });
  };

  const rename = (c, value) => {
    const n = value.trim();
    if (!n || n === c.name) return;
    run(() => api.categories.update(c.id, { name: n }));
  };

  const remove = (c) => {
    const n = used[c.id] || 0;
    if (!window.confirm(`Delete "${c.name}"?${n ? ` Its ${n} entries stay, just without a category.` : ''}`)) return;
    run(() => api.categories.remove(c.id));
  };

  const fillOld = () => run(async () => {
    const byCat = {};
    for (const [id, c] of guesses) (byCat[c] ||= []).push(id);
    for (const [c, ids] of Object.entries(byCat)) await api.tx.setCategory(ids, c);
    setMsg(`Done: ${guesses.length} entries got a category from their note. Check or change any of them in the Daily Log.`);
  });

  return (
    <section className="card">
      <div className="card-head"><h2>Categories</h2><span className="muted small">for spending</span></div>
      <p className="muted small">
        Pick one when you add a spending entry. The app picks it for you from the note
        (it learns: once "tea" is Food, the next "tea" is Food too).
      </p>
      <div className="cat-list">
        {categories.map((c) => (
          <div key={c.id} className="cat-item">
            <button className="color-dot sm" style={{ background: c.color }} onClick={() => setColorFor(colorFor === c.id ? null : c.id)} aria-label="Change colour" disabled={!canEdit} />
            <input className="input" defaultValue={c.name} readOnly={!canEdit} onBlur={(e) => rename(c, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            <span className="muted small nowrap">{used[c.id] || 0} entries</span>
            {canEdit && <button className="icon-btn" onClick={() => remove(c)} aria-label={`Delete ${c.name}`} disabled={busy}><Trash2 size={14} /></button>}
            {canEdit && colorFor === c.id && (
              <div className="color-row">
                {ACCOUNT_COLORS.concat(['#f97316', '#0ea5e9']).map((col) => (
                  <button key={col} className={`color-dot sm ${c.color === col ? 'on' : ''}`} style={{ background: col }}
                    onClick={() => { setColorFor(null); run(() => api.categories.update(c.id, { color: col })); }} aria-label={col} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {canEdit && (
        <form className="form-row" onSubmit={add}>
          <input className="input grow" placeholder="New category, e.g. Fees" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn ghost" disabled={busy || !name.trim()}>Add</button>
        </form>
      )}
      {canEdit && withoutCategory > 0 && (
        <div className="fill-old">
          <span className="small">
            {withoutCategory} spending entries have no category.
            {guesses.length > 0 ? ` ${guesses.length} of them can be filled in from their note.` : ''}
          </span>
          {guesses.length > 0 && <button className="btn ghost sm" onClick={fillOld} disabled={busy}><Wand2 size={13} /> Fill them in</button>}
        </div>
      )}
      {msg && <div className="form-saved">{msg}</div>}
    </section>
  );
}
