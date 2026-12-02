import { useMemo, useState } from 'react';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { Empty, PersonTag, Segmented } from '../components/ui';
import { CATEGORIES, PEOPLE, dayLabel, daysInMonth, guessCategory, money, monthLabel, monthOf, pad, round2, todayISO } from '../utils';

// Taken from the payments that repeat in your Excel sheet.
const SUGGESTED = [
  { name: 'Rent', person: 'parthiv', type: 'out', amount: 1170, due_day: 4, category: 'Rent' },
  { name: 'Phone recharge', person: 'parthiv', type: 'out', amount: 326.9, due_day: 5, category: 'Bills' },
  { name: 'Sayanth', person: 'parthiv', type: 'out', amount: 3000, due_day: 4, category: 'Friends' },
  { name: 'Housing loan', person: 'ajith', type: 'out', amount: 10100, due_day: 30, category: 'Loan / EMI' },
  { name: 'HDFC', person: 'ajith', type: 'out', amount: 3170, due_day: 17, category: 'Loan / EMI' },
  { name: 'Kuri', person: 'ajith', type: 'out', amount: 5000, due_day: 18, category: 'Loan / EMI' },
  { name: 'Phone recharge', person: 'ajith', type: 'out', amount: 349.9, due_day: 19, category: 'Bills' },
];

const emptyForm = { name: '', person: 'parthiv', type: 'out', amount: '', due_day: '', category: '' };

export default function Recurring({ txs, recurring, api, month, openEntry }) {
  const [form, setForm] = useState(null); // null = closed, {..} = new or edit
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const today = todayISO();
  const isCurrentMonth = month === monthOf(today);
  const monthTx = useMemo(() => txs.filter((t) => monthOf(t.date) === month), [txs, month]);

  const rows = useMemo(() => recurring
    .map((r) => {
      const paid = monthTx.find((t) => t.recurring_id === r.id);
      let status = 'due';
      if (paid) status = 'paid';
      else if (isCurrentMonth && r.due_day && Number(today.slice(8)) > r.due_day) status = 'overdue';
      else if (month < monthOf(today) && !paid) status = 'overdue';
      return { ...r, paid, status };
    })
    .sort((a, b) => (a.due_day || 99) - (b.due_day || 99)), [recurring, monthTx, isCurrentMonth, today, month]);

  async function save(e) {
    e.preventDefault();
    const amount = round2(form.amount);
    if (!form.name.trim() || !(amount > 0)) {
      setErr('Name and amount are needed');
      return;
    }
    setBusy(true);
    setErr('');
    const row = {
      name: form.name.trim(),
      person: form.person,
      type: form.type,
      amount,
      due_day: form.due_day ? Math.min(31, Math.max(1, Number(form.due_day))) : null,
      category: form.category || guessCategory(form.name, form.type),
    };
    try {
      if (form.id) await api.recurring.update(form.id, row);
      else await api.recurring.add(row);
      setForm(null);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  async function addSuggested() {
    setBusy(true);
    try {
      for (const s of SUGGESTED) await api.recurring.add(s);
    } catch (e) {
      window.alert(e.message);
    } finally {
      setBusy(false);
    }
  }

  function addNow(r) {
    openEntry({
      person: r.person, type: r.type, amount: r.amount, note: r.name, category: r.category, recurring_id: r.id,
      date: isCurrentMonth ? today : `${month}-${pad(Math.min(r.due_day || 1, daysInMonth(month)))}`,
    });
  }

  const totals = rows.filter((r) => r.active).reduce((s, r) => {
    s[r.person] += r.type === 'out' ? Number(r.amount) : 0;
    return s;
  }, { parthiv: 0, ajith: 0 });

  return (
    <div className="page">
      <section className="card">
        <div className="card-head">
          <h2>Payments that repeat every month · {monthLabel(month)}</h2>
          <button className="btn primary sm" onClick={() => setForm({ ...emptyForm })}><Plus size={14} /> New</button>
        </div>
        <p className="muted small">
          Monthly fixed costs: Parthiv {money(totals.parthiv)} · Ajith {money(totals.ajith)}.
          Press <b>Add now</b> to log a payment. It is then marked as paid for this month.
        </p>

        {rows.length === 0 ? (
          <Empty>
            No recurring payments yet.
            <div style={{ marginTop: 12 }}>
              <button className="btn primary" onClick={addSuggested} disabled={busy}>Add the ones from my Excel sheet</button>
            </div>
            <div className="muted small" style={{ marginTop: 8 }}>Rent, phone recharge, Sayanth, housing loan, HDFC and Kuri. You can edit them after.</div>
          </Empty>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Person</th><th>Due</th><th className="right">Amount</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.active ? '' : 'inactive'}>
                  <td><b>{r.name}</b><div className="muted small">{r.category}</div></td>
                  <td><PersonTag person={r.person} t={{}} /></td>
                  <td>{r.due_day ? `Day ${r.due_day}` : '—'}</td>
                  <td className="right"><span className={r.type === 'in' ? 'amt pos' : 'amt neg'}>{money(r.amount)}</span></td>
                  <td>
                    {!r.active ? <span className="pill grey">Paused</span>
                      : r.status === 'paid' ? <span className="pill green">Paid · {dayLabel(r.paid.date)}</span>
                        : r.status === 'overdue' ? <span className="pill red">Overdue</span>
                          : <span className="pill amber">Due</span>}
                  </td>
                  <td className="right nowrap">
                    {r.active && r.status !== 'paid' && <button className="btn ghost sm" onClick={() => addNow(r)}>Add now</button>}
                    <button className="icon-btn" onClick={() => api.recurring.update(r.id, { active: !r.active })} title={r.active ? 'Pause' : 'Resume'}>{r.active ? '⏸' : '▶'}</button>
                    <button className="icon-btn" onClick={() => setForm({ ...r, amount: String(r.amount), due_day: r.due_day || '' })} aria-label="Edit"><Pencil size={14} /></button>
                    <button
                      className="icon-btn"
                      aria-label="Delete"
                      onClick={() => window.confirm(`Delete "${r.name}"? Past entries stay.`) && api.recurring.remove(r.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {form && (
        <section className="card">
          <div className="card-head"><h2>{form.id ? 'Edit recurring payment' : 'New recurring payment'}</h2></div>
          <form className="entry-form" onSubmit={save}>
            <div className="form-row">
              <input className="input grow" placeholder="Name (e.g. Rent)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
              <input className="input" type="number" step="0.01" min="0" inputMode="decimal" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              <input className="input" type="number" min="1" max="31" placeholder="Due day (1-31)" value={form.due_day} onChange={(e) => setForm({ ...form, due_day: e.target.value })} />
            </div>
            <div className="form-row">
              <Segmented options={[['parthiv', 'Parthiv', PEOPLE.parthiv.color], ['ajith', 'Ajith', PEOPLE.ajith.color]]} value={form.person} onChange={(v) => setForm({ ...form, person: v })} />
              <Segmented options={[['out', 'Spent', '#e5484d'], ['in', 'Received', '#5c9a12']]} value={form.type} onChange={(v) => setForm({ ...form, type: v })} />
              <select className="input grow" value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">Category: auto</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            {err && <div className="form-error">{err}</div>}
            <div className="form-actions">
              <span className="grow" />
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
