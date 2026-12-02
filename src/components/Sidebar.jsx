import { LayoutDashboard, ListChecks, PieChart, Repeat, Scale, FileSpreadsheet, Settings, Lock, Wallet } from 'lucide-react';

const ITEMS = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['log', 'Daily Log', ListChecks],
  ['summary', 'Monthly Summary', PieChart],
  ['recurring', 'Recurring', Repeat],
  ['reconcile', 'Reconcile', Scale],
  ['import', 'Import / Export', FileSpreadsheet],
  ['settings', 'Settings', Settings],
];

export default function Sidebar({ page, nav, missingCount, onLock }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Wallet size={18} /></span>
        <span>Expense<b>Log</b></span>
      </div>
      <nav>
        {ITEMS.map(([key, label, Icon]) => (
          <button key={key} className={`nav-item ${page === key ? 'active' : ''}`} onClick={() => nav(key)}>
            <Icon size={18} />
            <span>{label}</span>
            {key === 'log' && missingCount > 0 && <em className="badge" title="Entries without a note">{missingCount}</em>}
          </button>
        ))}
        <button className="nav-item" onClick={onLock}>
          <Lock size={18} />
          <span>Lock</span>
        </button>
      </nav>
    </aside>
  );
}
