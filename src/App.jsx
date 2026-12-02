import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, configured, fetchAll } from './supabase';
import { buildChips, isMissingNote, monthOf, todayISO } from './utils';
import PinLock from './components/PinLock';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Modal from './components/Modal';
import EntryForm from './components/EntryForm';
import Dashboard from './pages/Dashboard';
import Log from './pages/Log';
import Summary from './pages/Summary';
import Recurring from './pages/Recurring';
import Reconcile from './pages/Reconcile';
import ImportExport from './pages/ImportExport';
import Settings from './pages/Settings';

export default function App() {
  const [session, setSession] = useState(null);
  const lock = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
  }, []);

  if (!configured) return <SetupNeeded />;
  if (!session) return <PinLock onUnlock={setSession} />;
  return <Shell onLock={lock} />;
}

function makeCrud(table, setter) {
  return {
    add: async (row) => {
      const { data, error } = await supabase.from(table).insert(row).select().single();
      if (error) throw error;
      setter((p) => [...p, data]);
      return data;
    },
    update: async (id, patch) => {
      const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single();
      if (error) throw error;
      setter((p) => p.map((x) => (x.id === id ? data : x)));
      return data;
    },
    remove: async (id) => {
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      setter((p) => p.filter((x) => x.id !== id));
    },
  };
}

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  log: 'Daily Log',
  summary: 'Monthly Summary',
  recurring: 'Recurring Payments',
  reconcile: 'Reconcile with Bank',
  import: 'Import / Export',
  settings: 'Settings',
};

function Shell({ onLock }) {
  const [page, setPage] = useState({ name: 'dashboard', params: {} });
  const [month, setMonth] = useState(monthOf(todayISO()));
  const [txs, setTxs] = useState([]);
  const [recurring, setRecurring] = useState([]);
  const [recons, setRecons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [autoLock, setAutoLock] = useState(() => Number(localStorage.getItem('autoLockMinutes') ?? 10));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [t, r, c] = await Promise.all([
        fetchAll('transactions', 'date'),
        fetchAll('recurring', 'created_at'),
        fetchAll('reconciliations', 'date'),
      ]);
      setTxs(t);
      setRecurring(r);
      setRecons(c);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-lock after inactivity
  useEffect(() => {
    if (!autoLock) return undefined;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(onLock, autoLock * 60000);
    };
    const events = ['mousemove', 'keydown', 'touchstart', 'click', 'scroll'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [autoLock, onLock]);

  const api = useMemo(() => {
    const tx = makeCrud('transactions', setTxs);
    return {
      tx,
      recurring: makeCrud('recurring', setRecurring),
      recons: makeCrud('reconciliations', setRecons),
      addMany: async (rows) => {
        const added = [];
        for (let i = 0; i < rows.length; i += 500) {
          const { data, error: err } = await supabase.from('transactions').insert(rows.slice(i, i + 500)).select();
          if (err) throw err;
          added.push(...data);
        }
        setTxs((p) => [...p, ...added]);
        return added.length;
      },
    };
  }, []);

  const chips = useMemo(() => buildChips(txs), [txs]);
  const missingCount = useMemo(() => txs.filter(isMissingNote).length, [txs]);
  const nav = (name, params = {}) => setPage({ name, params });
  const openEntry = (initial = null) => setModal({ initial, key: Date.now() });

  const common = { txs, month, api, openEntry, chips, nav, recurring };
  let content;
  switch (page.name) {
    case 'log':
      content = <Log key={JSON.stringify(page.params)} {...common} params={page.params} />;
      break;
    case 'summary':
      content = <Summary {...common} />;
      break;
    case 'recurring':
      content = <Recurring {...common} />;
      break;
    case 'reconcile':
      content = <Reconcile {...common} recons={recons} />;
      break;
    case 'import':
      content = <ImportExport {...common} />;
      break;
    case 'settings':
      content = <Settings autoLock={autoLock} setAutoLock={setAutoLock} onLock={onLock} />;
      break;
    default:
      content = <Dashboard {...common} missingCount={missingCount} />;
  }

  const editing = modal?.initial?.id;

  return (
    <div className="layout">
      <Sidebar page={page.name} nav={nav} missingCount={missingCount} onLock={onLock} />
      <main className="main">
        <Topbar
          title={PAGE_TITLES[page.name]}
          month={month}
          setMonth={setMonth}
          onAdd={() => openEntry()}
          onLock={onLock}
          showMonth={['dashboard', 'log', 'summary', 'recurring'].includes(page.name)}
        />
        {error && (
          <div className="banner error">
            Could not load data: {error} <button className="btn ghost sm" onClick={load}>Retry</button>
          </div>
        )}
        {loading ? <div className="loading">Loading your entries…</div> : content}
        <footer className="footer">Expense Log · Parthiv &amp; Ajith</footer>
      </main>

      <button className="fab" onClick={() => openEntry()} aria-label="Add entry">+</button>

      {modal && (
        <Modal title={editing ? 'Edit entry' : 'Add entry'} onClose={() => setModal(null)}>
          <EntryForm
            key={modal.key}
            initial={modal.initial}
            chips={chips}
            onSave={async (row) => {
              if (editing) await api.tx.update(modal.initial.id, row);
              else await api.tx.add(row);
              setModal(null);
            }}
            onSaveAnother={editing ? null : async (row) => { await api.tx.add(row); }}
            onDelete={editing ? async () => {
              if (!window.confirm('Delete this entry?')) return;
              await api.tx.remove(modal.initial.id);
              setModal(null);
            } : null}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}
    </div>
  );
}

function SetupNeeded() {
  return (
    <div className="center-screen">
      <div className="card setup">
        <h2>Almost there</h2>
        <p>The app is not connected to Supabase yet.</p>
        <p>
          Create a file called <code>.env.local</code> next to <code>package.json</code> (copy <code>.env.example</code>)
          and fill in <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code> and <code>VITE_LOGIN_EMAIL</code>.
          Then stop and restart <code>npm run dev</code>.
        </p>
        <p className="muted">On Vercel, add the same three values under Project → Settings → Environment Variables and redeploy.</p>
      </div>
    </div>
  );
}
