import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Empty, Segmented } from '../components/ui';
import { PEOPLE, balances, dayLabel, money, round2, sortDesc, todayISO } from '../utils';

export default function Reconcile({ txs, recons, api }) {
  const bal = useMemo(() => balances(txs), [txs]);
  const [bank, setBank] = useState('');
  const [note, setNote] = useState('');
  const [person, setPerson] = useState('parthiv');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const hasValue = bank !== '' && !Number.isNaN(Number(bank));
  const diff = hasValue ? round2(Number(bank) - bal.total) : 0;
  const history = [...recons].sort(sortDesc);

  async function saveCheck() {
    setBusy(true);
    setMsg('');
    try {
      await api.recons.add({ date: todayISO(), bank_balance: round2(bank), app_balance: bal.total, note: note.trim() || null });
      setMsg('Check saved.');
      setNote('');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function adjust() {
    if (!window.confirm(`Add a ${diff > 0 ? 'received' : 'spent'} entry of ${money(Math.abs(diff))} for ${PEOPLE[person].name} so the app matches the bank?`)) return;
    setBusy(true);
    try {
      await api.tx.add({
        date: todayISO(), person, type: diff > 0 ? 'in' : 'out', amount: Math.abs(diff), note: 'Bank adjustment', category: 'Other',
      });
      await api.recons.add({ date: todayISO(), bank_balance: round2(bank), app_balance: round2(bal.total + diff), note: `Adjusted ${money(diff, { sign: true })} on ${PEOPLE[person].name}` });
      setMsg('Adjustment added. The app now matches your bank.');
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Check against your bank app</h2></div>
          <p className="muted small">Open your bank app, type the balance you see, and compare it with the total in this app.</p>
          <div className="recon-grid">
            <div>
              <span className="muted small">Balance in this app</span>
              <div className="stat-value">{money(bal.total)}</div>
              <div className="muted small">Parthiv {money(bal.parthiv)} · Ajith {money(bal.ajith)}</div>
            </div>
            <div>
              <span className="muted small">Balance in your bank</span>
              <div className="amount-field">
                <span>₹</span>
                <input type="number" inputMode="decimal" step="0.01" placeholder="0" value={bank} onChange={(e) => setBank(e.target.value)} />
              </div>
            </div>
          </div>

          {hasValue && (
            <div className={`recon-result ${Math.abs(diff) < 0.01 ? 'ok' : 'off'}`}>
              {Math.abs(diff) < 0.01 ? '✓ Perfect match. Your log is correct.' : (
                <>
                  Difference: <b>{money(diff, { sign: true })}</b>
                  <div className="small">
                    {diff > 0 ? 'The bank has more money than the app. Maybe a received entry is missing.' : 'The bank has less money than the app. Maybe a spent entry is missing.'}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="form-row">
            <input className="input grow" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn primary" disabled={!hasValue || busy} onClick={saveCheck}>Save check</button>
          </div>

          {hasValue && Math.abs(diff) >= 0.01 && (
            <div className="adjust-box">
              <div className="small">Can't find the missing entry? Add an adjustment to:</div>
              <div className="form-row">
                <Segmented options={[['parthiv', 'Parthiv', PEOPLE.parthiv.color], ['ajith', 'Ajith', PEOPLE.ajith.color]]} value={person} onChange={setPerson} />
                <button className="btn ghost" disabled={busy} onClick={adjust}>Add adjustment of {money(Math.abs(diff))}</button>
              </div>
            </div>
          )}
          {msg && <div className="form-saved">{msg}</div>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Past checks</h2></div>
          {history.length === 0 ? <Empty>No checks yet.</Empty> : (
            <table className="table">
              <thead><tr><th>Date</th><th className="right">Bank</th><th className="right">App</th><th className="right">Diff</th><th /></tr></thead>
              <tbody>
                {history.map((r) => {
                  const d = round2(Number(r.bank_balance) - Number(r.app_balance));
                  return (
                    <tr key={r.id}>
                      <td className="nowrap">{dayLabel(r.date, true)}{r.note && <div className="muted small">{r.note}</div>}</td>
                      <td className="right">{money(r.bank_balance)}</td>
                      <td className="right">{money(r.app_balance)}</td>
                      <td className={`right ${Math.abs(d) < 0.01 ? 'pos' : 'neg'}`}>{Math.abs(d) < 0.01 ? '✓' : money(d, { sign: true })}</td>
                      <td className="right"><button className="icon-btn" onClick={() => window.confirm('Delete this check?') && api.recons.remove(r.id)} aria-label="Delete"><Trash2 size={14} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
