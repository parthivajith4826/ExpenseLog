import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, MessageCircle, Printer, Share2 } from 'lucide-react';
import Modal from './Modal';
import { Amount } from './ui';
import { money, monthLabel, monthReport, shiftMonth, shortDate, sortAccounts } from '../utils';

/** One person's (or the whole bank account's) month: to copy, send on WhatsApp, or print / save as PDF. */
export default function MonthSummary({ txs, accounts, categories, month: startMonth, onClose }) {
  const sorted = useMemo(() => [...accounts].sort(sortAccounts), [accounts]);
  const [accountId, setAccountId] = useState(() => sorted.find((a) => !a.archived)?.id || 'all');
  const [month, setMonth] = useState(startMonth);
  const [copied, setCopied] = useState(false);

  const all = accountId === 'all';
  const name = all ? 'Whole bank account' : sorted.find((a) => a.id === accountId)?.name || '';
  const r = useMemo(() => monthReport(txs, month, accountId, categories), [txs, month, accountId, categories]);
  const byId = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a])), [accounts]);

  const lines = [
    ['Opening balance', money(r.opening)],
    ['Received', money(r.received, { sign: true })],
    ['Spent', money(-r.spent)],
    ...(r.tin ? [['Transferred in', money(r.tin, { sign: true })]] : []),
    ...(r.tout ? [['Transferred out', money(-r.tout)]] : []),
  ];

  const text = [
    `*${name}: ${monthLabel(month)}*`,
    '',
    ...lines.map(([k, v]) => `${k}: ${v}`),
    `*Closing balance: ${money(r.closing)}*`,
    ...(r.byCategory.length ? ['', 'Spent on:', ...r.byCategory.map((c) => `• ${c.name}: ${money(c.amount)}`)] : []),
    ...(r.biggest.length ? ['', 'Biggest:', ...r.biggest.map((t) => `• ${shortDate(t.date, false)} ${t.note || 'No note'}: ${money(t.amount)}`)] : []),
    '',
    `${r.entries.length} entries`,
  ].join('\n');

  async function copy() {
    await navigator.clipboard.writeText(text.replace(/\*/g, ''));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  const share = () => navigator.share({ title: `${name}: ${monthLabel(month)}`, text: text.replace(/\*/g, '') }).catch(() => {});

  return (
    <Modal title="Month summary" onClose={onClose} wide>
      <div className="summary-controls">
        <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {sorted.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (archived)' : ''}</option>)}
          <option value="all">Whole bank account</option>
        </select>
        <div className="month-switch">
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
          <span className="month-label">{monthLabel(month)}</span>
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="print-area">
        <div className="report-head">
          <h2>{name}</h2>
          <span className="muted">{monthLabel(month)}</span>
        </div>

        <div className="report-lines">
          {lines.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
          <div className="closing"><span>Closing balance</span><b className={r.closing < 0 ? 'neg' : ''}>{money(r.closing)}</b></div>
        </div>

        {r.byCategory.length > 0 && (
          <>
            <h3 className="report-sub">Spent on</h3>
            <div className="cat-bars">
              {r.byCategory.map((c) => (
                <div key={c.id || 'none'} className="cat-bar-row">
                  <span className="cat-name"><i style={{ background: c.color }} />{c.name}</span>
                  <span className="bar"><span style={{ width: `${(c.amount / r.byCategory[0].amount) * 100}%`, background: c.color }} /></span>
                  <b>{money(c.amount)}</b>
                </div>
              ))}
            </div>
          </>
        )}

        <h3 className="report-sub">All entries ({r.entries.length})</h3>
        {r.entries.length === 0 ? <p className="muted">No entries this month.</p> : (
          <table className="table report-table">
            <tbody>
              {r.entries.map((t) => (
                <tr key={t.id}>
                  <td className="nowrap">{shortDate(t.date, false)}</td>
                  <td>{t.note || <span className="no-note-text">No note</span>}{all && <span className="muted small"> · {byId[t.account_id]?.name}{t.type === 'transfer' ? ` → ${byId[t.to_account_id]?.name}` : ''}</span>}</td>
                  <td className="right"><Amount t={!all && t.type === 'transfer' ? { ...t, type: t.account_id === accountId ? 'out' : 'in' } : t} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="form-actions summary-actions">
        <button className="btn ghost" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy text'}</button>
        {navigator.share && <button className="btn ghost" onClick={share}><Share2 size={15} /> Share</button>}
        <button className="btn ghost" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button>
        <span className="grow" />
        <button className="btn primary" onClick={whatsapp}><MessageCircle size={15} /> Send on WhatsApp</button>
      </div>
    </Modal>
  );
}
