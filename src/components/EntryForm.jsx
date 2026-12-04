import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import { activeAccounts, dayLabel, findDuplicate, guessCategory, learnCategories, money, round2, todayISO } from '../utils';
import { parseMoneyText } from '../parse';
import { friendlyMessage } from '../errors';
import { AccountPicker, Segmented } from './ui';

/**
 * Add / edit form.
 * - onSave(row): main button (Enter). In inline mode the form resets afterwards.
 * - onSaveAnother(row): optional second button that saves and keeps the form open.
 * - New entries can be filled from a pasted bank SMS (amount, spent / received, date).
 */
export default function EntryForm({ initial, accounts, txs = [], categories = [], chips = [], onSave, onSaveAnother, onDelete, onCancel, inline, compact }) {
  const choices = useMemo(() => {
    const list = activeAccounts(accounts);
    // when editing an entry of an archived account, still show that account
    for (const id of [initial?.account_id, initial?.to_account_id]) {
      const a = accounts.find((x) => x.id === id);
      if (a && !list.includes(a)) list.push(a);
    }
    return list;
  }, [accounts, initial]);

  const [f, setF] = useState(() => {
    const remembered = localStorage.getItem('lastAccount');
    const first = choices.find((a) => a.id === remembered)?.id || choices[0]?.id || '';
    const base = {
      date: todayISO(),
      account_id: first,
      to_account_id: choices.find((a) => a.id !== first)?.id || '',
      type: localStorage.getItem('lastType') || 'out',
      amount: '',
      note: '',
      category_id: null,
    };
    if (!initial) return base;
    return {
      ...base,
      ...initial,
      to_account_id: initial.to_account_id || base.to_account_id,
      amount: initial.amount != null ? String(initial.amount) : '',
      note: initial.note || '',
      category_id: initial.category_id || null,
    };
  });
  const learned = useMemo(() => learnCategories(txs), [txs]);
  // once the category is picked by hand (or the entry already had one) the note stops changing it
  const catByHand = useRef(Boolean(initial?.category_id));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const amountRef = useRef(null);
  const [sms, setSms] = useState(null); // null = box closed
  const [read, setRead] = useState(null); // what was found in the SMS

  useEffect(() => {
    if (!inline) amountRef.current?.focus();
  }, [inline]);

  const set = (k, v) => setF((p) => {
    const next = { ...p, [k]: v };
    if (k === 'account_id' && next.to_account_id === v) next.to_account_id = choices.find((a) => a.id !== v)?.id || '';
    if (k === 'note' && !catByHand.current) next.category_id = guessCategory(v, categories, learned);
    return next;
  });

  function readSms(text) {
    setSms(text);
    if (!text.trim()) return setRead(null);
    const r = parseMoneyText(text);
    setRead(r);
    if (r.amount) {
      setErr('');
      setF((p) => ({ ...p, amount: String(r.amount), type: r.type, date: r.date }));
    }
  }
  const closeSms = () => { setSms(null); setRead(null); };

  const duplicate = useMemo(() => {
    if (initial?.id || !(Number(f.amount) > 0) || f.type === 'transfer') return null;
    return findDuplicate(txs, { amount: round2(f.amount), type: f.type, date: f.date });
  }, [txs, f.amount, f.type, f.date, initial]);

  if (choices.length === 0) {
    return <div className="hint">Add an account first (Accounts page), then you can log entries.</div>;
  }

  async function submit(another) {
    const amount = round2(f.amount);
    if (!(amount > 0)) {
      setErr('Enter an amount');
      amountRef.current?.focus();
      return;
    }
    if (!f.date) return setErr('Pick a date');
    if (f.type === 'transfer' && (!f.to_account_id || f.to_account_id === f.account_id)) return setErr('Pick who receives the transfer');
    setBusy(true);
    setErr('');
    try {
      const note = f.note.trim();
      const row = {
        date: f.date,
        account_id: f.account_id,
        to_account_id: f.type === 'transfer' ? f.to_account_id : null,
        type: f.type,
        amount,
        note: note || null,
        ...(categories.length ? { category_id: f.type === 'out' ? f.category_id || null : null } : {}),
      };
      localStorage.setItem('lastAccount', f.account_id);
      localStorage.setItem('lastType', f.type);
      await (another ? onSaveAnother : onSave)(row);
      if (another || inline) {
        setF((p) => ({ ...p, amount: '', note: '', category_id: null }));
        catByHand.current = false;
        closeSms();
        setSaved(`Saved ${money(amount)}${note ? ` · ${note}` : ''}`);
        setTimeout(() => setSaved(''), 2500);
        amountRef.current?.focus();
      }
    } catch (e) {
      setErr(`${friendlyMessage(e)} What you typed is kept.`);
    } finally {
      setBusy(false);
    }
  }

  const typeColor = { out: 'var(--red)', in: 'var(--green)', transfer: '#64748b' };

  return (
    <form className={`entry-form ${inline ? 'inline' : ''} ${compact ? 'compact' : ''}`} onSubmit={(e) => { e.preventDefault(); submit(false); }}>
      {!initial?.id && (sms === null ? (
        <button type="button" className="sms-open" onClick={() => setSms('')}>
          <ClipboardPaste size={14} /> Paste a bank SMS to fill this in
        </button>
      ) : (
        <div className="sms-box">
          <div className="sms-head">
            <span className="small"><ClipboardPaste size={14} /> Paste the bank SMS</span>
            <button type="button" className="icon-btn" onClick={closeSms} aria-label="Close"><X size={14} /></button>
          </div>
          <textarea
            className="input"
            rows={3}
            autoFocus
            placeholder="e.g. Rs.500.00 debited from A/c XX1234 on 03-12-26 to VPA riju@okaxis…"
            value={sms}
            onChange={(e) => readSms(e.target.value)}
          />
          {read && (read.amount ? (
            <div className={`sms-found ${read.isPayment ? '' : 'warn'}`}>
              {read.isPayment ? '✓ Found' : '⚠ This may not be a payment (OTP, reminder or request?). Found'}{' '}
              <b>{money(read.amount)}</b> {read.type === 'in' ? 'received' : 'spent'} on {dayLabel(read.date)}
              {read.party && <> · {read.type === 'in' ? 'from' : 'to'} <b>{read.party}</b></>}.
              {' '}Check the account, then type a note.
            </div>
          ) : (
            <div className="sms-found warn">⚠ No amount found in this message. Type it in below.</div>
          ))}
        </div>
      ))}
      <div className="amount-field" style={{ borderColor: typeColor[f.type] }}>
        <span>₹</span>
        <input
          ref={amountRef}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder="0"
          value={f.amount}
          onChange={(e) => set('amount', e.target.value)}
        />
      </div>

      <div className="form-row">
        <AccountPicker accounts={choices} value={f.account_id} onChange={(v) => set('account_id', v)} />
        <Segmented
          options={[
            ['out', 'Spent', '#e5484d'],
            ['in', 'Received', '#5c9a12'],
            ...(choices.length > 1 ? [['transfer', 'Transfer', '#64748b']] : []),
          ]}
          value={f.type}
          onChange={(v) => set('type', v)}
        />
      </div>

      {f.type === 'transfer' && (
        <div className="form-row transfer-row">
          <span className="muted small">Give to</span>
          <AccountPicker accounts={choices} exclude={f.account_id} value={f.to_account_id} onChange={(v) => set('to_account_id', v)} small />
          <span className="muted small">Bank total does not change. Use it when one borrows from or pays back another.</span>
        </div>
      )}

      <div className="form-row">
        <input className="input grow" placeholder="Note: what was it for?" value={f.note} onChange={(e) => set('note', e.target.value)} />
        <input className="input" type="date" value={f.date} max={todayISO()} onChange={(e) => set('date', e.target.value)} />
      </div>

      {chips.length > 0 && (
        <div className="chips">
          {(compact ? chips.slice(0, 6) : chips).map((c) => (
            <button key={c} type="button" className={`chip ${f.note.toLowerCase() === c.toLowerCase() ? 'on' : ''}`} onClick={() => set('note', c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {f.type === 'out' && categories.length > 0 && (
        <div className="cat-pick">
          <span className="muted small">Category</span>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`cat-chip ${f.category_id === c.id ? 'on' : ''}`}
              style={f.category_id === c.id ? { background: c.color, borderColor: c.color } : undefined}
              onClick={() => {
                catByHand.current = true;
                set('category_id', f.category_id === c.id ? null : c.id);
              }}
            >
              <i style={{ background: c.color }} />{c.name}
            </button>
          ))}
        </div>
      )}

      {duplicate && (
        <div className="sms-found warn">
          ⚠ Already logged? {money(duplicate.amount)} {duplicate.type === 'in' ? 'received' : 'spent'} on {dayLabel(duplicate.date)}
          {duplicate.note ? ` (${duplicate.note})` : ''}.
        </div>
      )}
      {err && <div className="form-error box" role="alert">{err}</div>}
      {saved && <div className="form-saved">✓ {saved}</div>}

      <div className="form-actions">
        {onDelete && <button type="button" className="btn danger-ghost" onClick={onDelete} disabled={busy}>Delete</button>}
        <span className="grow" />
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>}
        {onSaveAnother && <button type="button" className="btn ghost" onClick={() => submit(true)} disabled={busy}>Save &amp; add another</button>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : initial?.id ? 'Save changes' : 'Add entry'}
        </button>
      </div>
    </form>
  );
}
