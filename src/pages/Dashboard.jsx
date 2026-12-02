import { useMemo } from 'react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell,
} from 'recharts';
import { AlertCircle, CalendarClock, Pencil, TrendingDown } from 'lucide-react';
import EntryForm from '../components/EntryForm';
import { Amount, Empty, PersonTag, Ring } from '../components/ui';
import {
  CATEGORY_COLORS, PEOPLE, balances, categorySplit, dailySeries, dayLabel, daysInMonth, debtText,
  isMissingNote, money, monthLabel, monthOf, pad, shiftMonth, sortDesc, summarize, todayISO,
} from '../utils';

const tooltipMoney = (v) => money(v);

export default function Dashboard({ txs, month, chips, api, openEntry, nav, recurring, missingCount }) {
  const today = todayISO();
  const monthStart = `${month}-01`;
  const bal = useMemo(() => balances(txs), [txs]);
  const monthTx = useMemo(() => txs.filter((t) => monthOf(t.date) === month), [txs, month]);
  const opening = useMemo(() => balances(txs, { before: monthStart }).total, [txs, monthStart]);
  const sum = useMemo(() => summarize(monthTx), [monthTx]);
  const days = useMemo(() => dailySeries(monthTx, month), [monthTx, month]);
  const cats = useMemo(() => categorySplit(monthTx), [monthTx]);
  const recent = useMemo(() => [...txs].sort(sortDesc).slice(0, 8), [txs]);

  const received = sum.parthiv.in + sum.ajith.in;
  const spent = sum.parthiv.out + sum.ajith.out;
  const available = opening + received;
  const leftPct = available > 0 ? Math.max(0, ((available - spent) / available) * 100) : 0;

  const isCurrentMonth = month === monthOf(today);
  const daysElapsed = isCurrentMonth ? Number(today.slice(8)) : daysInMonth(month);
  const avgDaily = daysElapsed ? spent / daysElapsed : 0;
  const todaySpent = txs.filter((t) => t.date === today && t.type === 'out').reduce((s, t) => s + Number(t.amount), 0);
  const prevSpent = useMemo(() => {
    const prev = shiftMonth(month, -1);
    const s = summarize(txs.filter((t) => monthOf(t.date) === prev));
    return s.parthiv.out + s.ajith.out;
  }, [txs, month]);
  const change = prevSpent > 0 ? ((spent - prevSpent) / prevSpent) * 100 : null;

  const upcoming = recurring
    .filter((r) => r.active)
    .filter((r) => !monthTx.some((t) => t.recurring_id === r.id))
    .sort((a, b) => (a.due_day || 99) - (b.due_day || 99))
    .slice(0, 5);

  return (
    <div className="page">
      {/* ---------- Row 1: overview ---------- */}
      <div className="hero-grid">
        <section className="card hero">
          <div className="hero-ring">
            <Ring value={leftPct} label={`${leftPct.toFixed(1)}%`} sub="money left" />
            <div className="ring-stats">
              <div><span>Opening</span><b>{money(opening)}</b></div>
              <div><span>Received</span><b className="pos">{money(received)}</b></div>
              <div><span>Spent</span><b className="neg">{money(spent)}</b></div>
            </div>
          </div>
          <div className="hero-main">
            <div className="big-stats">
              <Stat label="Bank total" value={money(bal.total)} />
              <Stat label="Parthiv" value={money(bal.parthiv)} color={PEOPLE.parthiv.color} negative={bal.parthiv < 0} />
              <Stat label="Ajith" value={money(bal.ajith)} color={PEOPLE.ajith.color} negative={bal.ajith < 0} />
              <Stat label="Between you" value={debtText(bal.debt)} small />
            </div>
            <div className="strip">
              <ResponsiveContainer width="100%" height={110}>
                <BarChart data={days} barCategoryGap={2}>
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a93a3' }} interval={2} />
                  <Tooltip formatter={tooltipMoney} labelFormatter={(d) => dayLabel(`${month}-${pad(d)}`)} cursor={{ fill: '#f1f5ea' }} />
                  <Bar dataKey="parthiv" name="Parthiv" stackId="a" fill={PEOPLE.parthiv.color} radius={[0, 0, 0, 0]} />
                  <Bar dataKey="ajith" name="Ajith" stackId="a" fill={PEOPLE.ajith.color} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className="legend">
                <span><i style={{ background: PEOPLE.parthiv.color }} />Parthiv spent</span>
                <span><i style={{ background: PEOPLE.ajith.color }} />Ajith spent</span>
                <span className="muted">Daily spending · {monthLabel(month)}</span>
              </div>
            </div>
          </div>
        </section>

        <div className="side-cards">
          <section className="card mini">
            <div className="mini-head"><TrendingDown size={16} /> Today spent</div>
            <div className="mini-value">{money(todaySpent)}</div>
            <div className="muted small">Daily average this month: {money(avgDaily)}</div>
            <div className="bar"><span style={{ width: `${Math.min(100, avgDaily ? (todaySpent / avgDaily) * 50 : 0)}%` }} /></div>
            {change !== null && (
              <div className={`small ${change > 0 ? 'neg' : 'pos'}`}>
                {change > 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% vs last month
              </div>
            )}
          </section>
          <section className={`card mini ${missingCount ? 'warn' : ''}`}>
            <div className="mini-head"><AlertCircle size={16} /> Entries without a note</div>
            <div className="mini-value">{missingCount}</div>
            {missingCount > 0 ? (
              <button className="btn ghost sm" onClick={() => nav('log', { noNote: true, allMonths: true })}>Add notes now →</button>
            ) : (
              <div className="muted small">Every entry has a note. Nice!</div>
            )}
          </section>
        </div>
      </div>

      {/* ---------- Row 2: quick add + recent ---------- */}
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Quick add</h2></div>
          <EntryForm inline chips={chips} onSave={(row) => api.tx.add(row)} />
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Recent entries</h2>
            <button className="btn ghost sm" onClick={() => nav('log')}>View all</button>
          </div>
          {recent.length === 0 ? (
            <Empty>No entries yet. Add your first one, or import your Excel sheet.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Person</th><th>Note</th><th className="right">Amount</th><th /></tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id} className={isMissingNote(t) ? 'missing' : ''}>
                    <td className="nowrap">{dayLabel(t.date)}</td>
                    <td><PersonTag t={t} /></td>
                    <td>{t.note || <span className="no-note-text">No note</span>}</td>
                    <td className="right"><Amount t={t} /></td>
                    <td className="right"><button className="icon-btn" onClick={() => openEntry(t)} aria-label="Edit"><Pencil size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {/* ---------- Row 3: charts ---------- */}
      <div className="grid-2 wide-left">
        <section className="card">
          <div className="card-head"><h2>Spending trend</h2><span className="muted small">{monthLabel(month)}</span></div>
          <div className="chart-with-stats">
            <div className="chart-stats">
              <div><span><i style={{ background: PEOPLE.parthiv.color }} />Parthiv spent</span><b>{money(sum.parthiv.out)}</b></div>
              <div><span><i style={{ background: PEOPLE.ajith.color }} />Ajith spent</span><b>{money(sum.ajith.out)}</b></div>
              <div><span><i style={{ background: 'var(--green)' }} />Received</span><b>{money(received)}</b></div>
            </div>
            <div className="chart-area">
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={days} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PEOPLE.parthiv.color} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={PEOPLE.parthiv.color} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PEOPLE.ajith.color} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={PEOPLE.ajith.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef1f5" vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a93a3' }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a93a3' }} width={52} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={tooltipMoney} labelFormatter={(d) => dayLabel(`${month}-${pad(d)}`)} />
                  <Area type="monotone" dataKey="parthiv" name="Parthiv" stroke={PEOPLE.parthiv.color} strokeWidth={2} fill="url(#gP)" />
                  <Area type="monotone" dataKey="ajith" name="Ajith" stroke={PEOPLE.ajith.color} strokeWidth={2} fill="url(#gA)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>Spending by category</h2></div>
          {cats.length === 0 ? (
            <Empty>No spending this month yet.</Empty>
          ) : (
            <div className="donut-wrap">
              <div className="donut">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={cats} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={2} stroke="none">
                      {cats.map((c) => <Cell key={c.name} fill={CATEGORY_COLORS[c.name] || '#cbd5e1'} />)}
                    </Pie>
                    <Tooltip formatter={tooltipMoney} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center"><b>{money(spent)}</b><span>spent</span></div>
              </div>
              <ul className="cat-list">
                {cats.slice(0, 6).map((c) => (
                  <li key={c.name}>
                    <i style={{ background: CATEGORY_COLORS[c.name] || '#cbd5e1' }} />
                    <span>{c.name}</span>
                    <b>{money(c.value)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* ---------- Row 4: upcoming recurring ---------- */}
      <section className="card">
        <div className="card-head">
          <h2><CalendarClock size={16} /> Upcoming recurring payments</h2>
          <button className="btn ghost sm" onClick={() => nav('recurring')}>Manage</button>
        </div>
        {upcoming.length === 0 ? (
          <Empty>{recurring.length ? `Everything for ${monthLabel(month)} is added.` : 'No recurring payments yet. Add rent, Kuri, HDFC… on the Recurring page.'}</Empty>
        ) : (
          <div className="upcoming">
            {upcoming.map((r) => (
              <div key={r.id} className="upcoming-item">
                <div>
                  <b>{r.name}</b>
                  <div className="muted small"><PersonTag person={r.person} t={{}} /> · day {r.due_day || '—'}</div>
                </div>
                <div className="right">
                  <div className="amt neg">{money(r.amount)}</div>
                  <button
                    className="btn ghost sm"
                    onClick={() => openEntry({
                      person: r.person, type: r.type, amount: r.amount, note: r.name, category: r.category,
                      recurring_id: r.id,
                      date: isCurrentMonth ? today : `${month}-${pad(Math.min(r.due_day || 1, daysInMonth(month)))}`,
                    })}
                  >
                    Add now
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, color, negative, small }) {
  return (
    <div className="stat">
      <div className="stat-label">{color && <i style={{ background: color }} />}{label}</div>
      <div className={`stat-value ${negative ? 'neg' : ''} ${small ? 'small-value' : ''}`}>{value}</div>
    </div>
  );
}
