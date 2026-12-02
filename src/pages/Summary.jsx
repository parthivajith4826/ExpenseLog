import { useMemo } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { Amount, Empty, PersonTag } from '../components/ui';
import {
  CATEGORY_COLORS, PEOPLE, balances, categorySplit, dayLabel, money, monthLabel, monthOf, shiftMonth, summarize,
} from '../utils';

export default function Summary({ txs, month }) {
  const monthTx = useMemo(() => txs.filter((t) => monthOf(t.date) === month), [txs, month]);
  const sum = useMemo(() => summarize(monthTx), [monthTx]);
  const opening = useMemo(() => balances(txs, { before: `${month}-01` }), [txs, month]);
  const closing = useMemo(() => balances(txs, { before: `${shiftMonth(month, 1)}-01` }), [txs, month]);
  const cats = useMemo(() => categorySplit(monthTx), [monthTx]);
  const top = useMemo(
    () => monthTx.filter((t) => t.type === 'out').sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 5),
    [monthTx],
  );
  const last6 = useMemo(() => {
    const out = [];
    for (let i = 5; i >= 0; i -= 1) {
      const key = shiftMonth(month, -i);
      const s = summarize(txs.filter((t) => monthOf(t.date) === key));
      out.push({ month: monthLabel(key, true), Parthiv: Math.round(s.parthiv.out), Ajith: Math.round(s.ajith.out) });
    }
    return out;
  }, [txs, month]);

  return (
    <div className="page">
      <div className="grid-2">
        {['parthiv', 'ajith'].map((p) => (
          <section key={p} className="card person-card" style={{ borderTop: `3px solid ${PEOPLE[p].color}` }}>
            <div className="card-head"><h2>{PEOPLE[p].name}</h2><span className="muted small">{monthLabel(month)}</span></div>
            <div className="summary-rows">
              <Row label="Opening balance" value={money(opening[p])} />
              <Row label="Received" value={money(sum[p].in, { sign: true })} cls="pos" />
              <Row label="Spent" value={money(-sum[p].out)} cls="neg" />
              {(sum[p].tin > 0 || sum[p].tout > 0) && (
                <Row label="Transfers (in / out)" value={`${money(sum[p].tin)} / ${money(sum[p].tout)}`} />
              )}
              <Row label="Closing balance" value={money(closing[p])} strong cls={closing[p] < 0 ? 'neg' : ''} />
            </div>
          </section>
        ))}
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Top 5 expenses</h2></div>
          {top.length === 0 ? <Empty>No spending this month.</Empty> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Person</th><th>Note</th><th className="right">Amount</th></tr></thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.id}>
                    <td className="nowrap">{dayLabel(t.date)}</td>
                    <td><PersonTag t={t} /></td>
                    <td>{t.note || <span className="no-note-text">No note</span>}</td>
                    <td className="right"><Amount t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <div className="card-head"><h2>By category</h2></div>
          {cats.length === 0 ? <Empty>No spending this month.</Empty> : (
            <div className="cat-bars">
              {cats.map((c) => (
                <div key={c.name} className="cat-bar">
                  <span>{c.name}</span>
                  <div className="bar"><span style={{ width: `${(c.value / cats[0].value) * 100}%`, background: CATEGORY_COLORS[c.name] || '#cbd5e1' }} /></div>
                  <b>{money(c.value)}</b>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>Spending: last 6 months</h2></div>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={last6} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#eef1f5" vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#8a93a3' }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a93a3' }} width={52} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
            <Tooltip formatter={(v) => money(v)} cursor={{ fill: '#f6f8f2' }} />
            <Legend iconType="circle" />
            <Bar dataKey="Parthiv" fill={PEOPLE.parthiv.color} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Ajith" fill={PEOPLE.ajith.color} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>
    </div>
  );
}

function Row({ label, value, cls = '', strong }) {
  return (
    <div className={`summary-row ${strong ? 'strong' : ''}`}>
      <span>{label}</span>
      <b className={cls}>{value}</b>
    </div>
  );
}
