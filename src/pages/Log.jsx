import { useMemo, useState } from 'react';
import { Pencil, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Empty } from '../components/ui';
import { friendlyMessage } from '../errors';
import {
  accountById, isMissingNote, money, monthLabel, monthOf, shiftMonth, shortDate, sortAccounts, sortAsc, sortDesc, todayISO, touches,
} from '../utils';

const PERIODS = [
  ['month', 'Selected month'],
  ['3m', 'Last 3 months'],
  ['year', 'This year'],
  ['all', 'All time'],
  ['custom', 'Pick dates…'],
];
const SORTS = {
  new: sortDesc,
  old: sortAsc,
  big: (a, b) => b.amount - a.amount || sortDesc(a, b),
  small: (a, b) => a.amount - b.amount || sortDesc(a, b),
};
const PAGE = 200;

export default function Log({ txs, accounts, categories, month, api, openEntry, params = {}, canEdit }) {
  const [period, setPeriod] = useState(params.allMonths ? 'all' : 'month');
  const [from, setFrom] = useState(`${month}-01`);
  const [to, setTo] = useState(todayISO());
  const [account, setAccount] = useState(params.account || 'all');
  const [type, setType] = useState('all');
  const [category, setCategory] = useState(params.category || 'all');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [q, setQ] = useState('');
  const [noNote, setNoNote] = useState(Boolean(params.noNote));
  const [sort, setSort] = useState('new');
  const [shown, setShown] = useState(PAGE);
  const [moreOpen, setMoreOpen] = useState(false); // phones: the extra filters fold away
  const byId = useMemo(() => accountById(accounts), [accounts]);
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);

  const [start, end, periodText] = useMemo(() => {
    const today = todayISO();
    const thisMonth = monthOf(today);
    switch (period) {
      case '3m': return [`${shiftMonth(thisMonth, -2)}-01`, today, 'last 3 months'];
      case 'year': return [`${today.slice(0, 4)}-01-01`, today, `${today.slice(0, 4)}`];
      case 'all': return ['0000-01-01', '9999-12-31', 'all time'];
      case 'custom': return [from || '0000-01-01', to || '9999-12-31', `${from ? shortDate(from) : 'start'} – ${to ? shortDate(to) : 'today'}`];
      default: return [`${month}-01`, `${month}-31`, monthLabel(month)];
    }
  }, [period, from, to, month]);

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const lo = min === '' ? null : Number(min);
    const hi = max === '' ? null : Number(max);
    return txs
      .filter((t) => t.date >= start && t.date <= end)
      .filter((t) => account === 'all' || touches(t, account))
      .filter((t) => type === 'all' || t.type === type)
      .filter((t) => category === 'all' || (category === 'none' ? t.type === 'out' && !t.category_id : t.category_id === category))
      .filter((t) => (lo === null || Number(t.amount) >= lo) && (hi === null || Number(t.amount) <= hi))
      .filter((t) => !noNote || isMissingNote(t))
      .filter((t) => !query || (t.note || '').toLowerCase().includes(query) || String(t.amount).includes(query))
      .sort(SORTS[sort]);
  }, [txs, start, end, account, type, category, min, max, noNote, q, sort]);

  // money in / out from the point of view of the chosen account (transfers count when one account is picked)
  const signOf = (t) => {
    if (t.type === 'in') return 1;
    if (t.type === 'out') return -1;
    if (account === 'all') return 0;
    return t.account_id === account ? -1 : 1;
  };
  let totalIn = 0;
  let totalOut = 0;
  for (const t of list) {
    const s = signOf(t);
    if (s > 0) totalIn += Number(t.amount);
    if (s < 0) totalOut += Number(t.amount);
  }

  const filtered = account !== 'all' || type !== 'all' || category !== 'all' || min || max || q || noNote || period !== 'month';
  const extraCount = [account !== 'all', type !== 'all', category !== 'all', min || max, noNote, sort !== 'new'].filter(Boolean).length;
  function clear() {
    setPeriod('month'); setAccount('all'); setType('all'); setCategory('all');
    setMin(''); setMax(''); setQ(''); setNoNote(false); setSort('new');
  }

  async function remove(t) {
    try {
      await api.tx.remove(t.id); // an "Undo" bar appears
    } catch (e) {
      window.alert(friendlyMessage(e));
    }
  }

  return (
    <div className="page">
      <section className="card log-filters">
        <div className="filter-row">
          <select className="input" value={period} onChange={(e) => { setPeriod(e.target.value); setShown(PAGE); }}>
            {PERIODS.map(([v, l]) => <option key={v} value={v}>{v === 'month' ? monthLabel(month) : l}</option>)}
          </select>
          {period === 'custom' && (
            <span className="range">
              <input className="input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
              <span className="muted">to</span>
              <input className="input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </span>
          )}
          <div className="search grow">
            <Search size={15} />
            <input placeholder="Search note" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search note" />
          </div>
          <button className={`btn ghost sm filters-toggle ${extraCount ? 'on' : ''}`} onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen}>
            <SlidersHorizontal size={14} /> Filters{extraCount ? ` (${extraCount})` : ''}
          </button>
        </div>

        <div className={`filter-row more ${moreOpen ? 'open' : ''}`}>
          <select className="input" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="all">All accounts</option>
            {[...accounts].sort(sortAccounts).map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (archived)' : ''}</option>)}
          </select>
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">Spent &amp; received</option>
            <option value="out">Only spent</option>
            <option value="in">Only received</option>
            <option value="transfer">Only transfers</option>
          </select>
          {categories.length > 0 && (
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="none">No category</option>
            </select>
          )}
          <span className="range amount-range">
            <span className="muted">₹</span>
            <input className="input" type="number" inputMode="decimal" min="0" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} aria-label="Smallest amount" />
            <span className="muted">to</span>
            <input className="input" type="number" inputMode="decimal" min="0" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} aria-label="Biggest amount" />
          </span>
          <label className="check"><input type="checkbox" checked={noNote} onChange={(e) => setNoNote(e.target.checked)} /> No note</label>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="big">Biggest amount</option>
            <option value="small">Smallest amount</option>
          </select>
          {filtered && <button className="btn ghost sm" onClick={clear}><X size={13} /> Clear</button>}
        </div>

      </section>

      <div className="stat-boxes">
        <section className="card stat-box"><span>Received</span><b className="pos">+{money(totalIn)}</b></section>
        <section className="card stat-box"><span>Spent</span><b className="neg">−{money(totalOut)}</b></section>
        <section className="card stat-box"><span>Difference</span><b className={totalIn - totalOut < 0 ? 'neg' : ''}>{money(totalIn - totalOut, { sign: true })}</b></section>
        <section className="card stat-box"><span>Entries · {periodText}</span><b>{list.length}</b></section>
      </div>

      {list.length === 0 ? (
        <section className="card"><Empty>No entries match. Try another period or clear the filters.</Empty></section>
      ) : (
        <section className="card log">
          <div className="log-row log-head">
            <span>Amount</span><span>Date</span><span>Note</span><span>Category</span><span>Account</span><span />
          </div>
          {list.slice(0, shown).map((t) => {
            const s = signOf(t);
            return (
              <div key={t.id} className={`log-row ${isMissingNote(t) ? 'missing' : ''}`}>
                <span className={`amt ${s > 0 ? 'pos' : s < 0 ? 'neg' : 'neutral'}`}>
                  {s > 0 ? '+' : s < 0 ? '−' : '⇄ '}{money(t.amount)}
                </span>
                <span className="log-date">{shortDate(t.date, period !== 'month')}</span>
                <NoteCell t={t} api={api} canEdit={canEdit} />
                <CategoryCell t={t} categories={categories} catById={catById} api={api} canEdit={canEdit} />
                <span className="person-tag log-account">
                  <i style={{ background: byId[t.account_id]?.color }} />
                  {byId[t.account_id]?.name}{t.type === 'transfer' && ` → ${byId[t.to_account_id]?.name}`}
                </span>
                <span className="row-actions">
                  {canEdit && (
                    <>
                      <button className="icon-btn" onClick={() => openEntry(t)} aria-label="Edit"><Pencil size={14} /></button>
                      <button className="icon-btn" onClick={() => remove(t)} aria-label="Delete"><Trash2 size={14} /></button>
                    </>
                  )}
                </span>
              </div>
            );
          })}
          {list.length > shown && (
            <button className="show-more" onClick={() => setShown((n) => n + PAGE)}>Show more ({list.length - shown} left)</button>
          )}
        </section>
      )}
    </div>
  );
}

function CategoryCell({ t, categories, catById, api, canEdit }) {
  if (t.type !== 'out' || categories.length === 0) return <span className="log-cat" />;
  const c = catById[t.category_id];
  if (!canEdit) return <span className="log-cat">{c && <span className="cat-select" style={{ color: c.color, borderColor: `${c.color}55`, cursor: 'default' }}>{c.name}</span>}</span>;
  return (
    <span className="log-cat">
      <select
        className={`cat-select ${c ? '' : 'empty'}`}
        style={c ? { color: c.color, borderColor: `${c.color}55` } : undefined}
        value={t.category_id || ''}
        onChange={(e) => api.tx.update(t.id, { category_id: e.target.value || null }).catch((err) => window.alert(friendlyMessage(err)))}
        aria-label="Category"
      >
        <option value="">+ Category</option>
        {categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    </span>
  );
}

function NoteCell({ t, api, canEdit }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(t.note || '');

  async function save() {
    setEditing(false);
    const note = val.trim();
    if (note === (t.note || '')) return;
    try {
      await api.tx.update(t.id, { note: note || null });
    } catch (e) {
      window.alert(friendlyMessage(e));
      setVal(t.note || '');
    }
  }

  if (!canEdit) return <span className="note" title={t.note || undefined}>{t.note || <span className="no-note-text">No note</span>}</span>;
  if (editing) {
    return (
      <input
        className="input inline-input"
        autoFocus
        value={val}
        placeholder="What was it for?"
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setVal(t.note || ''); setEditing(false); }
        }}
      />
    );
  }
  if (isMissingNote(t)) return <button className="no-note" onClick={() => setEditing(true)}>+ Add note</button>;
  return <span className="note" onDoubleClick={() => setEditing(true)} title="Double-click to edit">{t.note}</span>;
}
