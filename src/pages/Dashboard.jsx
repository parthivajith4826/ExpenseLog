import { useMemo } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AlertCircle, ChevronRight, Share2 } from 'lucide-react';
import EntryForm from '../components/EntryForm';
import { Empty } from '../components/ui';
import {
  accountById, balances, dailySeries, dayLabel, isMissingNote, money, monthLabel, monthOf, pad,
  monthReport, shiftMonth, shortDate, sortDesc, summarize, todayISO,
} from '../utils';

export default function Dashboard({ txs, accounts, categories, month, chips, api, openEntry, nav, missingCount, openSummary, canEdit }) {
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
  const recent = useMemo(() => [...txs].sort(sortDesc).slice(0, 7), [txs]);

  // archived accounts still show if they had money this month
  const shown = accounts.filter((a) => !a.archived || sum[a.id]).sort((a, b) => (a.archived - b.archived) || (a.sort_order - b.sort_order));
  const monthIn = Object.values(sum).reduce((s, x) => s + x.in, 0);
  const monthOut = Object.values(sum).reduce((s, x) => s + x.out, 0);
  const balanceOf = (id) => (isCurrentMonth ? now.by[id] : closing.by[id]) || 0;

  const signed = (t) => (t.type === 'in' ? 1 : t.type === 'out' ? -1 : 0);

  return (
    <div className="page dash">
      {missingCount > 0 && (
        <button className="nudge amber slim" onClick={() => nav('log', { noNote: true, allMonths: true })}>
          <AlertCircle size={15} /> {missingCount} {missingCount === 1 ? 'entry has' : 'entries have'} no note.{canEdit && ' Add them while you remember.'}
          <ChevronRight size={15} className="nudge-go" />
        </button>
      )}

      {/* ---------- Numbers ---------- */}
      <section className="card kpi-strip">
        <div className="kpi kpi-total">
          <span className="kpi-label">{isCurrentMonth ? 'Bank total now' : `Bank total, end of ${monthLabel(month, true)}`}</span>
          <span className="kpi-value big">{money(isCurrentMonth ? now.total : closing.total)}</span>
          <span className="kpi-sub">{shown.length} {shown.length === 1 ? 'account' : 'accounts'}</span>
        </div>
        {shown.map((a) => {
          const s = sum[a.id] || { in: 0, out: 0, tin: 0, tout: 0 };
          const bal = balanceOf(a.id);
          const budget = Number(a.monthly_budget) || 0;
          const pct = budget ? (s.out / budget) * 100 : 0;
          return (
            <button key={a.id} className={`kpi kpi-account ${a.archived ? 'archived' : ''}`} onClick={() => nav('log', { account: a.id })} title={`See ${a.name}'s entries`}>
              <span className="kpi-label"><i style={{ background: a.color }} />{a.name}{a.archived && <em className="pill grey">archived</em>}</span>
              <span className={`kpi-value ${bal < 0 ? 'neg' : ''}`}>{money(bal)}</span>
              {budget > 0 ? (
                <>
                  <span className="bar"><span className={pct >= 100 ? 'over' : pct >= 80 ? 'near' : ''} style={{ width: `${Math.min(100, pct)}%` }} /></span>
                  <span className={`kpi-sub ${pct >= 100 ? 'neg' : ''}`}>
                    {pct >= 100 ? `Over budget by ${money(s.out - budget)}` : `${money(s.out)} of ${money(budget)} budget`}
                  </span>
                </>
              ) : (
                <>
                  <span className="kpi-sub">Opening {money(opening.by[a.id] || 0)}</span>
                  <span className="kpi-sub kpi-inout-sm">
                    <span className="pos">+{money(s.in + s.tin)}</span>
                    <span className="neg">−{money(s.out + s.tout)}</span>
                  </span>
                </>
              )}
              {bal < 0 && <span className="kpi-sub neg">Using someone else's money</span>}
            </button>
          );
        })}
        <div className="kpi kpi-month">
          <span className="kpi-label">{monthLabel(month)}{isCurrentMonth ? ' so far' : ''}</span>
          <span className="kpi-inout"><span className="pos">+{money(monthIn)}</span><span className="neg">−{money(monthOut)}</span></span>
          <button className="link-btn inline kpi-share" onClick={() => openSummary(month)}><Share2 size={13} /> Share month summary</button>
        </div>
      </section>

      {/* ---------- Add · where · recent ---------- */}
      <div className={`dash-row ${canEdit ? '' : 'two'}`}>
        {canEdit && (
          <section className="card">
            <div className="card-head"><h2>Quick add</h2></div>
            <EntryForm inline compact accounts={accounts} txs={txs} categories={categories} chips={chips} onSave={(row) => api.tx.add(row)} />
          </section>
        )}

        <section className="card">
          <div className="card-head"><h2>Where the money went</h2><span className="muted small">{money(monthOut)}</span></div>
          {byCategory.length === 0 ? <Empty>No spending in {monthLabel(month)}.</Empty> : (
            <>
              <div className="stack-bar" aria-hidden="true">
                {byCategory.map((c) => <i key={c.id || 'none'} style={{ width: `${(c.amount / monthOut) * 100}%`, background: c.color }} />)}
              </div>
              <div className="cat-list-rows">
                {byCategory.map((c) => (
                  <button key={c.id || 'none'} className="cat-line" onClick={() => nav('log', { category: c.id || 'none' })} title="See these entries">
                    <i style={{ background: c.color }} />
                    <span className="cat-line-name">{c.name}</span>
                    <b>{money(c.amount)}</b>
                    <span className="muted small">{Math.round((c.amount / monthOut) * 100)}%</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Recent</h2>
            <button className="link-btn inline small" onClick={() => nav('log')}>View all</button>
          </div>
          {recent.length === 0 ? <Empty>No entries yet.</Empty> : <MiniRows rows={recent} byId={byId} signed={signed} openEntry={openEntry} canEdit={canEdit} />}
        </section>
      </div>

      {/* ---------- Per day · biggest ---------- */}
      <div className="dash-row wide">
        <section className="card">
          <div className="card-head">
            <h2>Spending per day</h2>
            <div className="legend inline">{shown.map((a) => <span key={a.id}><i style={{ background: a.color }} />{a.name}</span>)}</div>
          </div>
          {monthOut === 0 ? <Empty>No spending in {monthLabel(month)}.</Empty> : (
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={days} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#eef1f5" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#5b6270' }} interval={2} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#5b6270' }} width={44} tickFormatter={(v) => (v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : v)} />
                <Tooltip formatter={(v, id) => [money(v), byId[id]?.name || id]} labelFormatter={(d) => dayLabel(`${month}-${pad(d)}`)} cursor={{ fill: '#f6f8f2' }} />
                {shown.map((a, i) => (
                  <Bar key={a.id} dataKey={a.id} stackId="s" fill={a.color} radius={i === shown.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </section>
        <section className="card">
          <div className="card-head"><h2>Biggest expenses</h2><span className="muted small">{monthLabel(month, true)}</span></div>
          {top.length === 0 ? <Empty>Nothing spent yet.</Empty> : <MiniRows rows={top} byId={byId} signed={signed} openEntry={openEntry} canEdit={canEdit} />}
        </section>
      </div>
    </div>
  );
}

/** Compact list: amount (green / red), date, note. When changes are on, click a line to edit it. */
function MiniRows({ rows, byId, signed, openEntry, canEdit }) {
  const Line = canEdit ? 'button' : 'div';
  return (
    <div className="mini-rows">
      {rows.map((t) => {
        const s = signed(t);
        return (
          <Line key={t.id} className={`mini-row ${isMissingNote(t) ? 'missing' : ''}`} onClick={canEdit ? () => openEntry(t) : undefined} title={canEdit ? 'Edit' : undefined}>
            <b className={`amt ${s > 0 ? 'pos' : s < 0 ? 'neg' : 'neutral'}`}>{s > 0 ? '+' : s < 0 ? '−' : '⇄ '}{money(t.amount)}</b>
            <span className="mini-date">{shortDate(t.date, false)}</span>
            <span className="mini-note">
              {t.type === 'transfer'
                ? `${byId[t.account_id]?.name} → ${byId[t.to_account_id]?.name}${t.note ? ` · ${t.note}` : ''}`
                : t.note || <span className="no-note-text">No note</span>}
            </span>
          </Line>
        );
      })}
    </div>
  );
}
