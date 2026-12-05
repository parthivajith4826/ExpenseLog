import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { ACCOUNT_COLORS, balances, money, nextColor, round2, sortAccounts, todayISO } from '../utils';
import { friendlyMessage } from '../errors';

export default function Accounts({ accounts, txs, api, firstRun }) {
  const [form, setForm] = useState(firstRun ? blankForm(accounts) : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const bal = useMemo(() => balances(txs), [txs]);
  const counts = useMemo(() => {
    const c = {};
    for (const t of txs) {
      c[t.account_id] = (c[t.account_id] || 0) + 1;
      if (t.to_account_id) c[t.to_account_id] = (c[t.to_account_id] || 0) + 1;
    }
    return c;
  }, [txs]);

  const list = [...accounts].sort(sortAccounts);
  const active = list.filter((a) => !a.archived);
  const archived = list.filter((a) => a.archived);

  async function save(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setErr('Give the account a name');
    if (accounts.some((a) => a.id !== form.id && a.name.toLowerCase() === name.toLowerCase())) return setErr('An account with this name already exists');
    const budget = form.monthly_budget === '' ? null : round2(form.monthly_budget);
    if (budget !== null && !(budget > 0)) return setErr('Budget must be more than 0, or leave it empty');
    // only asked for a new account; saved as its first "received" entry
    const current = form.id || form.current_amount === '' ? 0 : round2(form.current_amount);
    if (current < 0) return setErr('Current amount cannot be less than 0');
    setBusy(true);
    setErr('');
    try {
      const row = { name, color: form.color, monthly_budget: budget };
      if (form.id) await api.accounts.update(form.id, row);
      else {
        const added = await api.accounts.add({ ...row, sort_order: Math.max(0, ...accounts.map((a) => a.sort_order)) + 1 });
        if (current > 0) {
          try {
            await api.tx.add({ date: todayISO(), account_id: added.id, type: 'in', amount: current, note: 'Opening balance' });
          } catch (e3) {
            window.alert(`${name} was added, but the current amount was not saved. Add it as a "Received" entry. ${friendlyMessage(e3)}`);
          }
        }
      }
      setForm(null);
    } catch (e2) {
      setErr(friendlyMessage(e2));
    } finally {
      setBusy(false);
    }
  }

  async function archive(a) {
    const b = bal.by[a.id] || 0;
    const warn = Math.abs(b) >= 0.01 ? `\n\n${a.name} still has ${money(b)}. It stays in the bank total until you move it with a Transfer.` : '';
    if (!window.confirm(`Archive ${a.name}? It will be hidden from new entries, but old entries stay.${warn}`)) return;
    await run(() => api.accounts.update(a.id, { archived: true }));
  }

  async function remove(a) {
    if (!window.confirm(`Delete ${a.name} for good?`)) return;
    await run(() => api.accounts.remove(a.id));
  }

  async function run(fn) {
    try {
      await fn();
    } catch (e) {
      window.alert(friendlyMessage(e));
    }
  }

  const Row = ({ a }) => {
    const n = counts[a.id] || 0;
    const b = bal.by[a.id] || 0;
    return (
      <div className={`account-row ${a.archived ? 'archived' : ''}`}>
        <span className="swatch" style={{ background: a.color }} />
        <div className="grow">
          <b>{a.name}</b>
          <div className="muted small">
            {n} entries{a.monthly_budget ? ` · budget ${money(a.monthly_budget)}/month` : ''}
          </div>
        </div>
        <span className={`amt ${b < 0 ? 'neg' : ''}`}>{money(b)}</span>
        <span className="row-actions always">
          {!a.archived && <button className="icon-btn" title="Edit" onClick={() => setForm({ ...a, monthly_budget: a.monthly_budget ?? '' })}><Pencil size={15} /></button>}
          {a.archived
            ? <button className="icon-btn" title="Bring back" onClick={() => run(() => api.accounts.update(a.id, { archived: false }))}><ArchiveRestore size={15} /></button>
            : n > 0 && <button className="icon-btn" title="Archive" onClick={() => archive(a)}><Archive size={15} /></button>}
          {n === 0 && <button className="icon-btn" title="Delete" onClick={() => remove(a)}><Trash2 size={15} /></button>}
        </span>
      </div>
    );
  };

  return (
    <div className="page narrow">
      {firstRun && (
        <section className="card intro">
          <h2>Who shares the bank account?</h2>
          <p className="muted">Create one account for each person whose money is in the bank account, for example yourself and a family member. You can add more, rename them or archive them later.</p>
        </section>
      )}

      {!firstRun && (
        <section className="card">
          <div className="card-head">
            <h2>Accounts</h2>
            <button className="btn primary sm" onClick={() => setForm(blankForm(accounts))}><Plus size={14} /> Add account</button>
          </div>
          {active.map((a) => <Row key={a.id} a={a} />)}
          <p className="muted small help">
            An account with entries can't be deleted, because that would change the bank total. <b>Archive</b> hides it instead,
            and you can bring it back any time. Move its money to someone else first with a <b>Transfer</b>.
          </p>
        </section>
      )}

      {form && (
        <section className="card">
          <div className="card-head"><h2>{form.id ? `Edit ${form.name}` : 'New account'}</h2></div>
          <form className="entry-form" onSubmit={save}>
            <div className="form-row">
              <input className="input grow" placeholder="Name (e.g. Parthiv)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
              <input
                className="input"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                placeholder="Monthly budget (optional)"
                value={form.monthly_budget}
                onChange={(e) => setForm({ ...form, monthly_budget: e.target.value })}
              />
            </div>
            {!form.id && (
              <div className="form-row">
                <input
                  className="input grow"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Current amount in this account (optional)"
                  aria-label="Current amount in this account"
                  value={form.current_amount}
                  onChange={(e) => setForm({ ...form, current_amount: e.target.value })}
                />
              </div>
            )}
            <div className="form-row">
              <span className="muted small">Colour</span>
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`color-dot ${form.color === c ? 'on' : ''}`}
                  style={{ background: c }}
                  onClick={() => setForm({ ...form, color: c })}
                  aria-label={c}
                />
              ))}
            </div>
            <p className="muted small">The budget is the most this account wants to spend in a month. The dashboard warns when it is close.</p>
            {err && <div className="form-error">{err}</div>}
            <div className="form-actions">
              <span className="grow" />
              {!firstRun && <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>}
              <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save' : 'Add account'}</button>
            </div>
          </form>
        </section>
      )}

      {archived.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Archived</h2></div>
          {archived.map((a) => <Row key={a.id} a={a} />)}
        </section>
      )}
    </div>
  );
}

function blankForm(accounts) {
  return { name: '', color: nextColor(accounts), monthly_budget: '', current_amount: '' };
}

