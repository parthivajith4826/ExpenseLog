import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, PEOPLE, guessCategory, money, otherPerson, round2, todayISO } from '../utils';
import { Segmented } from './ui';

function blank() {
  return {
    date: todayISO(),
    person: localStorage.getItem('lastPerson') || 'parthiv',
    type: localStorage.getItem('lastType') || 'out',
    amount: '',
    note: '',
    category: '',
    recurring_id: null,
  };
}

/**
 * Add / edit form.
 * - onSave(row): main button (Enter). In inline mode the form resets afterwards.
 * - onSaveAnother(row): optional second button that saves and keeps the form open.
 */
export default function EntryForm({ initial, chips = [], onSave, onSaveAnother, onDelete, onCancel, inline }) {
  const [f, setF] = useState(() => {
    const base = blank();
    if (!initial) return base;
    return {
      ...base,
      ...initial,
      amount: initial.amount != null ? String(initial.amount) : '',
      note: initial.note || '',
      category: initial.category || '',
    };
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const amountRef = useRef(null);

  useEffect(() => {
    if (!inline) amountRef.current?.focus();
  }, [inline]);

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  async function submit(another) {
    const amount = round2(f.amount);
    if (!(amount > 0)) {
      setErr('Enter an amount');
      amountRef.current?.focus();
      return;
    }
    if (!f.date) {
      setErr('Pick a date');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const note = f.note.trim();
      const row = {
        date: f.date,
        person: f.person,
        type: f.type,
        amount,
        note: note || null,
        category: f.category || guessCategory(note, f.type),
        recurring_id: f.recurring_id || null,
      };
      localStorage.setItem('lastPerson', f.person);
      localStorage.setItem('lastType', f.type);
      await (another ? onSaveAnother : onSave)(row);
      if (another || inline) {
        setF((p) => ({ ...p, amount: '', note: '', category: '', recurring_id: null }));
        setSaved(`Saved ${money(amount)}${note ? ` · ${note}` : ''}`);
        setTimeout(() => setSaved(''), 2500);
        amountRef.current?.focus();
      }
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  const typeColor = { out: 'var(--red)', in: 'var(--green)', transfer: '#64748b' };

  return (
    <form className={`entry-form ${inline ? 'inline' : ''}`} onSubmit={(e) => { e.preventDefault(); submit(false); }}>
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
        <Segmented
          options={[['parthiv', 'Parthiv', PEOPLE.parthiv.color], ['ajith', 'Ajith', PEOPLE.ajith.color]]}
          value={f.person}
          onChange={(v) => set('person', v)}
        />
        <Segmented
          options={[['out', 'Spent', '#e5484d'], ['in', 'Received', '#5c9a12'], ['transfer', 'Transfer', '#64748b']]}
          value={f.type}
          onChange={(v) => set('type', v)}
        />
      </div>

      {f.type === 'transfer' && (
        <div className="hint">
          {PEOPLE[f.person].name} gives {f.amount ? money(f.amount) : 'money'} to {PEOPLE[otherPerson(f.person)].name}.
          The bank total does not change. Use this when one of you borrows or pays back.
        </div>
      )}

      <div className="form-row">
        <input
          className="input grow"
          placeholder="Note: what was it for?"
          value={f.note}
          onChange={(e) => set('note', e.target.value)}
        />
        <input className="input" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
      </div>

      {chips.length > 0 && (
        <div className="chips">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              className={`chip ${f.note.toLowerCase() === c.toLowerCase() ? 'on' : ''}`}
              onClick={() => setF((p) => ({ ...p, note: c, category: guessCategory(c, p.type) }))}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="form-row">
        <select className="input grow" value={f.category} onChange={(e) => set('category', e.target.value)}>
          <option value="">Category: auto ({guessCategory(f.note, f.type)})</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {err && <div className="form-error">{err}</div>}
      {saved && <div className="form-saved">✓ {saved}</div>}

      <div className="form-actions">
        {onDelete && <button type="button" className="btn danger-ghost" onClick={onDelete} disabled={busy}>Delete</button>}
        <span className="grow" />
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>}
        {onSaveAnother && (
          <button type="button" className="btn ghost" onClick={() => submit(true)} disabled={busy}>Save &amp; add another</button>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Saving…' : initial?.id ? 'Save changes' : 'Add entry'}
        </button>
      </div>
    </form>
  );
}
