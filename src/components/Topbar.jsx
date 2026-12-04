import { ChevronLeft, ChevronRight, CalendarDays, Plus, Lock } from 'lucide-react';
import { monthLabel, shiftMonth, monthOf, todayISO } from '../utils';

export default function Topbar({ title, month, setMonth, onAdd, onLock, showMonth }) {
  const isCurrent = month === monthOf(todayISO());
  return (
    <header className="topbar">
      <h1>{title}</h1>
      <div className="topbar-actions">
        {showMonth && (
          <div className="month-switch">
            <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <button className="month-label" onClick={() => setMonth(monthOf(todayISO()))} title="Go to this month">
              <CalendarDays size={15} className="month-icon" /> <span className="month-long">{monthLabel(month)}</span><span className="month-short">{monthLabel(month, true)}</span>{isCurrent ? '' : ' ↺'}
            </button>
            <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
        )}
        {onAdd && <button className="btn primary add-btn" onClick={onAdd}><Plus size={16} /> Add entry</button>}
        <button className="icon-btn lock-btn" onClick={onLock} title="Lock"><Lock size={16} /></button>
      </div>
    </header>
  );
}
