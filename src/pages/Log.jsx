import { useMemo, useState } from 'react';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { Amount, Empty, PersonTag, Segmented } from '../components/ui';
import {
  PEOPLE, dayLabel, groupByDate, guessCategory, isMissingNote, money, monthLabel, monthOf, otherPerson, sortDesc,
} from '../utils';

export default function Log({ txs, month, api, openEntry, params = {} }) {
  const [person, setPerson] = useState('all');
  const [q, setQ] = useState('');
  const [noNote, setNoNote] = useState(Boolean(params.noNote));
  const [allMonths, setAllMonths] = useState(Boolean(params.allMonths));

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return txs
      .filter((t) => allMonths || monthOf(t.date) === month)
      .filter((t) => person === 'all' || t.person === person || (t.type === 'transfer' && otherPerson(t.person) === person))
      .filter((t) => !noNote || isMissingNote(t))
      .filter((t) => !query || (t.note || '').toLowerCase().includes(query) || (t.category || '').toLowerCase().includes(query) || String(t.amount).includes(query))
      .sort(sortDesc);
  }, [txs, month, person, q, noNote, allMonths]);

  const groups = useMemo(() => groupByDate(list), [list]);
  const totalIn = list.filter((t) => t.type === 'in').reduce((s, t) => s + Number(t.amount), 0);
  const totalOut = list.filter((t) => t.type === 'out').reduce((s, t) => s + Number(t.amount), 0);

  async function remove(t) {
    if (!window.confirm(`Delete ${money(t.amount)}${t.note ? ` (${t.note})` : ''} on ${dayLabel(t.date)}?`)) return;
    try {
      await api.tx.remove(t.id);
    } catch (e) {
      window.alert(e.message);
    }
  }

  return (
    <div className="page">
      <section className="card filters">
        <Segmented
          options={[['all', 'All'], ['parthiv', 'Parthiv', PEOPLE.parthiv.color], ['ajith', 'Ajith', PEOPLE.ajith.color]]}
          value={person}
          onChange={setPerson}
        />
        <div className="search">
          <Search size={15} />
          <input placeholder="Search note, category or amount" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="check"><input type="checkbox" checked={noNote} onChange={(e) => setNoNote(e.target.checked)} /> Only without note</label>
        <label className="check"><input type="checkbox" checked={allMonths} onChange={(e) => setAllMonths(e.target.checked)} /> All months</label>
        <div className="filter-totals">
          <span className="pos">In {money(totalIn)}</span>
          <span className="neg">Out {money(totalOut)}</span>
          <span className="muted">{list.length} entries · {allMonths ? 'all months' : monthLabel(month)}</span>
        </div>
      </section>

      {groups.length === 0 ? (
        <section className="card"><Empty>No entries match. Try another month or turn off filters.</Empty></section>
      ) : (
        <section className="card log">
          {groups.map((g) => (
            <div key={g.date} className="day-group">
              <div className="day-head">
                <b>{dayLabel(g.date, allMonths)}</b>
                <span>
                  {g.in > 0 && <span className="pos">+{money(g.in)}</span>}
                  {g.out > 0 && <span className="neg"> −{money(g.out)}</span>}
                </span>
              </div>
              {g.items.map((t) => (
                <div key={t.id} className={`log-row ${isMissingNote(t) ? 'missing' : ''}`}>
                  <PersonTag t={t} />
                  <NoteCell t={t} api={api} />
                  <span className="cat-pill">{t.category || 'Other'}</span>
                  <Amount t={t} />
                  <span className="row-actions">
                    <button className="icon-btn" onClick={() => openEntry(t)} aria-label="Edit"><Pencil size={14} /></button>
                    <button className="icon-btn" onClick={() => remove(t)} aria-label="Delete"><Trash2 size={14} /></button>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function NoteCell({ t, api }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(t.note || '');

  async function save() {
    setEditing(false);
    const note = val.trim();
    if (note === (t.note || '')) return;
    const patch = { note: note || null };
    if (!t.category || t.category === 'Other') patch.category = guessCategory(note, t.type);
    try {
      await api.tx.update(t.id, patch);
    } catch (e) {
      window.alert(e.message);
      setVal(t.note || '');
    }
  }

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
  if (isMissingNote(t)) {
    return <button className="no-note" onClick={() => setEditing(true)}>+ Add note</button>;
  }
  return <span className="note" onDoubleClick={() => setEditing(true)} title="Double-click to edit">{t.note}</span>;
}
