import { useMemo } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AlertCircle, Pencil, Share2 } from 'lucide-react';
import EntryForm from '../components/EntryForm';
import { AccountTag, Amount, Empty } from '../components/ui';
import {
  accountById, balances, dailySeries, dayLabel, isMissingNote, money, monthLabel, monthOf, pad,
  monthReport, shiftMonth, sortDesc, summarize, todayISO,
} from '../utils';

export default function Dashboard({ txs, accounts, categories, month, chips, api, openEntry, nav, missingCount, openSummary }) {
  const byId = useMemo(() => accountById(accounts), [accounts]);
  const monthStart = `${month}-01`;
  const nextStart = `${shiftMonth(month, 1)}-01`;
  const isCurrentMonth = month === monthOf(todayISO());

  const now = useMemo(() => balances(txs), [txs]);
  const opening = useMemo(() => balances(txs, { before: monthStart }), [txs, monthStart]);
  const closing = useMemo(() => balances(txs, { before: nextStart }), [txs, nextStart]);
  const monthTx = useMemo(() => txs.filter((t) => monthOf(t.date) === month), [txs, month]);
  const sum = useMemo(() => summarize(monthTx), [monthTx]);
  const days = useMemo(() => dailySeries(monthTx, month, accounts), [monthTx, month, accounts]);
  const top = useMemo(() => monthTx.filter((t) => t.type === 'out').sort((a, b) => b.amount - a.amount).slice(0, 5), [monthTx]);
  const byCategory = useMemo(() => monthReport(txs, month, 'all', categories).byCategory, [txs, month, categories]);
  const recent = useMemo(() => [...txs].sort(sortDesc).slice(0, 8), [txs]);

  // archived accounts still show if they had money this month
  const shown = accounts.filter((a) => !a.archived || sum[a.id]).sort((a, b) => (a.archived - b.archived) || (a.sort_order - b.sort_order));
  const monthIn = Object.values(sum).reduce((s, x) => s + x.in, 0);
  const monthOut = Object.values(sum).reduce((s, x) => s + x.out, 0);
  const balanceOf = (id) => (isCurrentMonth ? now.by[id] : closing.by[id]) || 0;

  return (
    <div className="page">
      {missingCount > 0 && (
        <div className="nudges">
          {missingCount > 0 && (
            <button className="nudge amber" onClick={() => nav('log', { noNote: true, allMonths: true })}>
              <AlertCircle size={16} /> {missingCount} entries have no note. Add them while you remember.
            </button>
          )}
        </div>
      )}

      {/* ---------- Balances ---------- */}
      <div className="balance-grid">
        <section className="card total-card">
          <div className="muted small">{isCurrentMonth ? 'Bank total now' : `Bank total at end of ${monthLabel(month)}`}</div>
          <div className="total-value">{money(isCurrentMonth ? now.total : closing.total)}</div>
          <div className="total-month">
            <span>{monthLabel(month)}</span>
            <span className="pos">In {money(monthIn)}</span>
            <span className="neg">Out {money(monthOut)}</span>
          </div>
          <button className="btn ghost sm share-btn" onClick={() => openSummary(month)}><Share2 size={13} /> Share month summary</button>
        </section>

        {shown.map((a) => {
          const s = sum[a.id] || { in: 0, out: 0, tin: 0, tout: 0 };
          const bal = balanceOf(a.id);
          const budget = Number(a.monthly_budget) || 0;
          const pct = budget ? (s.out / budget) * 100 : 0;
          return (
            <section key={a.id} className={`card account-card ${a.archived ? 'archived' : ''}`} style={{ borderTopColor: a.color }}>
              <div className="account-head">
                <span className="person-tag"><i style={{ background: a.color }} />{a.name}{a.archived && <em className="pill grey">archived</em>}</span>
              </div>
              <div className={`account-balance ${bal < 0 ? 'neg' : ''}`}>{money(bal)}</div>
              {bal < 0 && <div className="small neg">Using someone else's money</div>}
              <div className="account-month">
                <span>Opening <b>{money(opening.by[a.id] || 0)}</b></span>
                <span className="pos">In <b>{money(s.in + s.tin)}</b></span>
                <span className="neg">Out <b>{money(s.out + s.tout)}</b></span>
              </div>
              {budget > 0 && (
                <div className="budget">
                  <div className="budget-text">
                    <span>Budget {money(budget)}</span>
                    <span className={pct >= 100 ? 'neg' : ''}>{pct >= 100 ? `Over by ${money(s.out - budget)}` : `${money(budget - s.out)} left`}</span>
                  </div>
                  <div className="bar"><span className={pct >= 100 ? 'over' : pct >= 80 ? 'near' : ''} style={{ width: `${Math.min(100, pct)}%` }} /></div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* ---------- Add + recent ---------- */}
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Quick add</h2></div>
          <EntryForm inline accounts={accounts} txs={txs} categories={categories} chips={chips} onSave={(row) => api.tx.add(row)} />
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Recent entries</h2>
            <button className="btn ghost sm" onClick={() => nav('log')}>View all</button>
          </div>
          {recent.length === 0 ? <Empty>No entries yet.</Empty> : <EntryTable rows={recent} byId={byId} openEntry={openEntry} />}
        </section>
      </div>

      {/* ---------- This month ---------- */}
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Where the money went</h2><span className="muted small">{monthLabel(month)}</span></div>
          {byCategory.length === 0 ? <Empty>No spending in {monthLabel(month)}.</Empty> : (
            <div className="cat-bars">
              {byCategory.map((c) => (
                <button key={c.id || 'none'} className="cat-bar-row clickable" onClick={() => nav('log', { category: c.id || 'none' })} title="See these entries">
                  <span className="cat-name"><i style={{ background: c.color }} />{c.name}</span>
                  <span className="bar"><span style={{ width: `${(c.amount / byCategory[0].amount) * 100}%`, background: c.color }} /></span>
                  <b>{money(c.amount)}</b>
                  <span className="muted small pct">{Math.round((c.amount / monthOut) * 100)}%</span>
                </button>
              ))}
            </div>
          )}
          {categories.length > 0 && byCategory.some((c) => !c.id) && (
            <p className="muted small">Entries with no category: open them and pick one, or fill old ones in Settings → Categories.</p>
          )}
        </section>
        <section className="card">
          <div className="card-head"><h2>Biggest expenses</h2><span className="muted small">{monthLabel(month)}</span></div>
          {top.length === 0 ? <Empty>Nothing spent yet.</Empty> : <EntryTable rows={top} byId={byId} openEntry={openEntry} compact />}
        </section>
      </div>

      <div className="grid-1">
        <section className="card">
          <div className="card-head"><h2>Spending per day</h2><span className="muted small">{monthLabel(month)}</span></div>
          {monthOut === 0 ? <Empty>No spending in {monthLabel(month)}.</Empty> : (
            <>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={days} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#eef1f5" vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a93a3' }} interval={1} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a93a3' }} width={48} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={(v, id) => [money(v), byId[id]?.name || id]} labelFormatter={(d) => dayLabel(`${month}-${pad(d)}`)} cursor={{ fill: '#f6f8f2' }} />
                  {shown.map((a, i) => (
                    <Bar key={a.id} dataKey={a.id} stackId="s" fill={a.color} radius={i === shown.length - 1 ? [3, 3, 0, 0] : 0} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
              <div className="legend">
                {shown.map((a) => <span key={a.id}><i style={{ background: a.color }} />{a.name}</span>)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function EntryTable({ rows, byId, openEntry, compact }) {
  return (
    <table className="table clickable">
      <tbody>
        {rows.map((t) => (
          <tr key={t.id} className={isMissingNote(t) ? 'missing' : ''} onClick={() => openEntry(t)}>
            <td className="nowrap muted small">{dayLabel(t.date)}</td>
            {!compact && <td><AccountTag t={t} byId={byId} /></td>}
            <td>{t.note || <span className="no-note-text">No note</span>}</td>
            <td className="right"><Amount t={t} /></td>
            {!compact && <td className="right"><Pencil size={13} className="muted" /></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
