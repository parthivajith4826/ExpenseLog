import { useMemo, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { Empty } from '../components/ui';
import {
  balances, dayLabel, daysInMonth, money, monthLabel, monthOf, pad, round2, shiftMonth, sortAccounts, todayISO,
} from '../utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHADES = ['#e3f0cd', '#c2df94', '#93c14f', '#639a23', '#3f6212']; // little -> a lot

const compact = (v) => {
  const a = Math.abs(v);
  const s = a >= 100000 ? `${Number((a / 100000).toFixed(1))}L` : a >= 1000 ? `${Number((a / 1000).toFixed(1))}k` : String(Math.round(a));
  return v < 0 ? `−${s}` : s;
};

export default function Insights({ txs, accounts, month }) {
  return (
    <div className="page insights">
      <SpendingCalendar key={month} txs={txs} accounts={accounts} month={month} />
      <BalanceOverTime txs={txs} accounts={accounts} month={month} />
    </div>
  );
}

function SpendingCalendar({ txs, accounts, month }) {
  const [account, setAccount] = useState('all');
  const [picked, setPicked] = useState(null); // date whose entries are listed
  const spending = useMemo(
    () => txs.filter((t) => t.type === 'out' && monthOf(t.date) === month && (account === 'all' || t.account_id === account)),
    [txs, month, account],
  );

  const days = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const date = `${month}-${pad(i + 1)}`;
    const items = spending.filter((t) => t.date === date);
    return { n: i + 1, date, items, total: round2(items.reduce((s, t) => s + Number(t.amount), 0)) };
  });
  // shades compare the days with each other, so one very big day (rent) doesn't make the rest look empty
  const totals = days.map((d) => d.total).filter((v) => v > 0);
  const level = (v) => Math.ceil((totals.filter((x) => x <= v).length / totals.length) * SHADES.length) - 1;

  const [y, m] = month.split('-').map(Number);
  const blanks = (new Date(y, m - 1, 1).getDay() + 6) % 7; // weeks start on Monday
  const monthTotal = totals.reduce((s, v) => s + v, 0);
  const chosen = days.find((d) => d.date === picked);
  const today = todayISO();

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Spending calendar</h2>
          <span className="muted small">{monthLabel(month)} · {money(monthTotal)} spent on {totals.length} {totals.length === 1 ? 'day' : 'days'}</span>
        </div>
        <select className="input" value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Account">
          <option value="all">All accounts</option>
          {[...accounts].sort(sortAccounts).map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (archived)' : ''}</option>)}
        </select>
      </div>

      <div className="calendar-wrap">
        <div>
          <div className="calendar">
            {WEEKDAYS.map((d) => <span key={d} className="cal-head">{d}</span>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {days.map((d) => {
              const l = d.total > 0 ? level(d.total) : -1;
              return (
                <button
                  key={d.date}
                  className={`cal-day ${l >= 3 ? 'dark' : ''} ${d.date === picked ? 'on' : ''} ${d.date === today ? 'today' : ''} ${d.date > today ? 'future' : ''}`}
                  style={l >= 0 ? { background: SHADES[l] } : undefined}
                  onClick={() => setPicked(d.date === picked ? null : d.date)}
                  title={`${dayLabel(d.date)}: ${money(d.total)}`}
                  aria-label={`${dayLabel(d.date)}: ${money(d.total)} spent`}
                  aria-pressed={d.date === picked}
                >
                  <span>{d.n}</span>
                  {d.total > 0 && <b>{compact(d.total)}</b>}
                </button>
              );
            })}
          </div>
          <div className="cal-key muted small">Less {SHADES.map((c) => <i key={c} style={{ background: c }} />)} More</div>
        </div>

        <div className="cal-detail">
          {!chosen ? <p className="muted small">Tap a day to see what was spent.</p> : (
            <>
              <div className="cal-detail-head"><b>{dayLabel(chosen.date)}</b><b>{money(chosen.total)}</b></div>
              {chosen.items.length === 0 ? <p className="muted small">Nothing spent.</p> : chosen.items.map((t) => {
                const a = accounts.find((x) => x.id === t.account_id);
                return (
                  <div key={t.id} className="cal-entry">
                    <span className="person-tag"><i style={{ background: a?.color }} />{a?.name}</span>
                    <span className="cal-note">{t.note || <span className="no-note-text">No note</span>}</span>
                    <b>{money(t.amount)}</b>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function BalanceOverTime({ txs, accounts, month }) {
  const [count, setCount] = useState(6);
  const { data, shown } = useMemo(() => {
    const first = txs.reduce((min, t) => (!min || t.date < min ? t.date : min), '');
    const months = Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1)).filter((k) => first && k >= monthOf(first));
    const rows = months.map((k) => {
      const { by } = balances(txs, { before: `${shiftMonth(k, 1)}-01` });
      const row = { month: k };
      for (const a of accounts) row[a.id] = by[a.id] || 0;
      return row;
    });
    return { data: rows, shown: [...accounts].sort(sortAccounts).filter((a) => !a.archived || rows.some((r) => r[a.id] !== 0)) };
  }, [txs, accounts, month, count]);
  const last = data[data.length - 1];
  const shortMonth = (k) => monthLabel(k, true).replace(/ \d\d(\d\d)$/, ' ’$1');

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Balance over time</h2>
          <span className="muted small">Each account at the end of every month, up to {monthLabel(month)}</span>
        </div>
        <select className="input" value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="How far back">
          <option value={6}>6 months</option>
          <option value={12}>12 months</option>
        </select>
      </div>
      {!last ? <Empty>No entries up to {monthLabel(month)}.</Empty> : (
        <>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#eef1f5" vertical={false} />
              <XAxis dataKey="month" tickFormatter={shortMonth} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#5b6270' }} padding={{ left: 16, right: 16 }} />
              <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#5b6270' }} width={48} />
              <ReferenceLine y={0} stroke="#c9ced6" />
              <Tooltip formatter={(v, id) => [money(v), accounts.find((a) => a.id === id)?.name || id]} labelFormatter={(k) => monthLabel(k)} />
              {shown.map((a) => <Line key={a.id} dataKey={a.id} stroke={a.color} strokeWidth={2} dot={{ r: 4, fill: a.color, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />)}
            </LineChart>
          </ResponsiveContainer>
          <div className="balance-key">
            {shown.map((a) => (
              <span key={a.id} className="person-tag"><i style={{ background: a.color }} />{a.name}<b className={last[a.id] < 0 ? 'neg' : ''}>{money(last[a.id])}</b></span>
            ))}
          </div>
          {data.length === 1 && <p className="muted small">Only one month of entries so far. Lines appear from the second month.</p>}
        </>
      )}
    </section>
  );
}
