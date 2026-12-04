import { LayoutDashboard, ListChecks, Sparkles, Users, FileSpreadsheet, Settings, Lock, Wallet } from 'lucide-react';

const ITEMS = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['auto', 'Auto add', Sparkles],
  ['log', 'Daily Log', ListChecks],
  ['accounts', 'Accounts', Users],
  ['import', 'Import / Export', FileSpreadsheet],
  ['settings', 'Settings', Settings],
];

export default function Sidebar({ page, nav, missingCount, inboxCount, onLock }) {
  const badges = { log: [missingCount, 'Entries without a note', 'amber'], auto: [inboxCount, 'New from your phone', 'green'] };
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Wallet size={18} /></span>
        <span>Expense<b>Log</b></span>
      </div>
      <nav>
        {ITEMS.map(([key, label, Icon]) => {
          const [count, title, color] = badges[key] || [];
          return (
            <button key={key} className={`nav-item ${page === key ? 'active' : ''}`} onClick={() => nav(key)}>
              <Icon size={18} />
              <span>{label}</span>
              {count > 0 && <em className={`badge ${color}`} title={title}>{count}</em>}
            </button>
          );
        })}
        <button className="nav-item" onClick={onLock}>
          <Lock size={18} />
          <span>Lock</span>
        </button>
      </nav>
    </aside>
  );
}
