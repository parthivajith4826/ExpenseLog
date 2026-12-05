import { LayoutDashboard, ListChecks, Users, FileSpreadsheet, Settings, Lock, Wallet, ChartLine } from 'lucide-react';

const ITEMS = [
  ['dashboard', 'Dashboard', LayoutDashboard, 'Home'],
  ['log', 'Daily Log', ListChecks, 'Log'],
  ['insights', 'Insights', ChartLine, 'Insights'],
  ['accounts', 'Accounts', Users, 'Accounts'],
  ['import', 'Import / Export', FileSpreadsheet, 'Backup'],
  ['settings', 'Settings', Settings, 'Settings'],
];

export default function Sidebar({ page, nav, missingCount, onLock, autoLock }) {
  const badges = { log: [missingCount, 'Entries without a note', 'amber'] };
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Wallet size={18} /></span>
        <span>Expense<b>Log</b></span>
      </div>
      <nav>
        {ITEMS.map(([key, label, Icon, short]) => {
          const [count, title, color] = badges[key] || [];
          return (
            <a key={key} href={`#/${key}`} className={`nav-item ${page === key ? 'active' : ''}`} aria-current={page === key ? 'page' : undefined} onClick={(e) => { e.preventDefault(); nav(key); }}>
              <Icon size={18} />
              <span className="nav-long">{label}</span>
              <span className="nav-short">{short}</span>
              {count > 0 && <em className={`badge ${color}`} title={title}>{count}</em>}
            </a>
          );
        })}
      </nav>
      <div className="sidebar-lock">
        <span>{autoLock ? `Locks after ${autoLock} min idle` : 'Auto-lock is off'}</span>
        <button className="link-btn inline" onClick={onLock}><Lock size={13} /> Lock now</button>
      </div>
    </aside>
  );
}
