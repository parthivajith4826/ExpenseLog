import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, configured, fetchAll } from './supabase';
import { activeAccounts, buildChips, isMissingNote, monthOf, todayISO } from './utils';
import PinLock from './components/PinLock';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Modal from './components/Modal';
import EntryForm from './components/EntryForm';
import Dashboard from './pages/Dashboard';
import AutoAdd from './pages/AutoAdd';
import Log from './pages/Log';
import Accounts from './pages/Accounts';
import ImportExport from './pages/ImportExport';
import Settings from './pages/Settings';

// Text shared to the installed app from another app (Android "Share" menu) arrives as URL parameters.
function takeSharedText() {
  const params = new URLSearchParams(window.location.search);
  const text = [params.get('share_title'), params.get('share_text'), params.get('share_url')].filter(Boolean).join('\n');
  if (text) {
    sessionStorage.setItem('pendingShare', text);
    window.history.replaceState(null, '', window.location.pathname);
  }
}
takeSharedText();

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
  auto: 'Auto add from SMS & screenshots',
  log: 'Daily Log',
  accounts: 'Accounts',
  import: 'Import / Export',
  settings: 'Settings',
};

function Shell({ onLock }) {
  const [page, setPage] = useState({ name: 'dashboard', params: {} });
  const [month, setMonth] = useState(monthOf(todayISO()));
  const [accounts, setAccounts] = useState([]);
  const [txs, setTxs] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [autoLock, setAutoLock] = useState(() => Number(localStorage.getItem('autoLockMinutes') ?? 10));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [a, t, i] = await Promise.all([
        fetchAll('accounts', 'created_at'),
        fetchAll('transactions', 'date'),
        supabase.from('inbox').select('*').eq('status', 'new').order('received_at').then(({ data, error: e }) => {
          if (e) throw e;
          return data;
        }),
      ]);
      setAccounts(a);
      setTxs(t);
      setInbox(i);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Something was shared to the app before it was unlocked: open Auto add with it.
  useEffect(() => {
    const shared = sessionStorage.getItem('pendingShare');
    if (shared) {
      sessionStorage.removeItem('pendingShare');
      setPage({ name: 'auto', params: { shared } });
    }
  }, []);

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

  const api = useMemo(() => ({
    tx: makeCrud('transactions', setTxs),
    accounts: makeCrud('accounts', setAccounts),
    inbox: {
      ...makeCrud('inbox', setInbox),
      // handled items leave the list
      resolve: async (id, patch) => {
        const { error: e } = await supabase.from('inbox').update(patch).eq('id', id);
        if (e) throw e;
        setInbox((p) => p.filter((x) => x.id !== id));
      },
      refresh: async () => {
        const { data, error: e } = await supabase.from('inbox').select('*').eq('status', 'new').order('received_at');
        if (e) throw e;
        setInbox(data);
      },
    },
    addMany: async (rows) => {
      const added = [];
      for (let i = 0; i < rows.length; i += 500) {
        const { data, error: e } = await supabase.from('transactions').insert(rows.slice(i, i + 500)).select();
        if (e) throw e;
        added.push(...data);
      }
      setTxs((p) => [...p, ...added]);
      return added.length;
    },
  }), []);

  const active = useMemo(() => activeAccounts(accounts), [accounts]);
  const chips = useMemo(() => buildChips(txs), [txs]);
  const missingCount = useMemo(() => txs.filter(isMissingNote).length, [txs]);
  const nav = (name, params = {}) => setPage({ name, params });
  const openEntry = (initial = null) => setModal({ initial, key: Date.now() });

  const common = { txs, accounts, active, month, api, openEntry, chips, nav };
  let content;
  if (!loading && !error && accounts.length === 0 && page.name !== 'settings') {
    content = <Accounts {...common} firstRun />;
  } else {
    switch (page.name) {
      case 'auto':
        content = <AutoAdd key={page.params.shared || 'auto'} {...common} inbox={inbox} params={page.params} />;
        break;
      case 'log':
        content = <Log key={JSON.stringify(page.params)} {...common} params={page.params} />;
        break;
      case 'accounts':
        content = <Accounts {...common} />;
        break;
      case 'import':
        content = <ImportExport {...common} />;
        break;
      case 'settings':
        content = <Settings autoLock={autoLock} setAutoLock={setAutoLock} onLock={onLock} api={api} />;
        break;
      default:
        content = <Dashboard {...common} missingCount={missingCount} inboxCount={inbox.length} />;
    }
  }

  const editing = modal?.initial?.id;

  return (
    <div className="layout">
      <Sidebar page={page.name} nav={nav} missingCount={missingCount} inboxCount={inbox.length} onLock={onLock} />
      <main className="main">
        <Topbar
          title={PAGE_TITLES[page.name]}
          month={month}
          setMonth={setMonth}
          onAdd={() => openEntry()}
          onLock={onLock}
          showMonth={['dashboard', 'log'].includes(page.name)}
        />
        {error && (
          <div className="banner error">
            Could not load data: {error} <button className="btn ghost sm" onClick={load}>Retry</button>
          </div>
        )}
        {loading ? <div className="loading">Loading your entries…</div> : content}
      </main>

      {active.length > 0 && <button className="fab" onClick={() => openEntry()} aria-label="Add entry">+</button>}

      {modal && (
        <Modal title={editing ? 'Edit entry' : 'Add entry'} onClose={() => setModal(null)}>
          <EntryForm
            key={modal.key}
            initial={modal.initial}
            accounts={accounts}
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
