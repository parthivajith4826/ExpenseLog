import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, configured, fetchAll, isDemo } from './supabase';
import { activeAccounts, buildChips, isMissingNote, money, monthOf, sortCategories, todayISO } from './utils';
import PinLock from './components/PinLock';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Modal from './components/Modal';
import EntryForm from './components/EntryForm';
import MonthSummary from './components/MonthSummary';
import ErrorScreen, { ErrorBoundary, LoadError } from './components/ErrorScreen';
import SkeletonFor from './components/Skeleton';
import { errorKind, friendlyMessage } from './errors';
import Dashboard from './pages/Dashboard';
import Log from './pages/Log';
import Insights from './pages/Insights';
import Accounts from './pages/Accounts';
import ImportExport from './pages/ImportExport';
import Settings from './pages/Settings';

export default function App() {
  const [session, setSession] = useState(null);
  const [lockReason, setLockReason] = useState(''); // '' | 'idle' | 'session' | 'manual'
  const lock = useCallback(async (reason = 'manual') => {
    if (isDemo) return window.location.reload(); // a fresh page is the only way out of the demo
    setLockReason(typeof reason === 'string' ? reason : 'manual');
    setSession(null);
    await supabase.auth.signOut().catch(() => {}); // works offline too
  }, []);

  if (!configured) return <SetupNeeded />;
  if (!session) return <PinLock onUnlock={(s) => { setLockReason(''); setSession(s); }} reason={lockReason} />;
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

// Pages live in the address (#/log) so Back / Forward and bookmarks work.
const pageFromHash = () => (window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0] || 'dashboard');

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  log: 'Daily Log',
  insights: 'Insights',
  accounts: 'Accounts',
  import: 'Import / Export',
  settings: 'Settings',
};

function Shell({ onLock }) {
  const [page, setPage] = useState(() => ({ name: pageFromHash(), params: {} }));
  const [online, setOnline] = useState(() => navigator.onLine);
  const [month, setMonth] = useState(monthOf(todayISO()));
  const [accounts, setAccounts] = useState([]);
  const [txs, setTxs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [needsCategories, setNeedsCategories] = useState(false);
  const [undo, setUndo] = useState(null); // { row } of the last deleted entry
  const [summary, setSummary] = useState(null); // month whose summary is open
  const txsRef = useRef(txs);
  txsRef.current = txs;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  // The app always opens for viewing only; changing data has to be switched on.
  const [editMode, setEditMode] = useState(false);
  const [autoLock, setAutoLock] = useState(() => Number(localStorage.getItem('autoLockMinutes') ?? 10));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [a, t] = await Promise.all([
        fetchAll('accounts', 'created_at'),
        fetchAll('transactions', 'date'),
      ]);
      setAccounts(a);
      setTxs(t);
      // categories need the 003 database update; the app still works without it
      try {
        setCategories((await fetchAll('categories', 'sort_order')).sort(sortCategories));
        setNeedsCategories(false);
      } catch (e) {
        if (errorKind(e) !== 'update') throw e;
        setCategories([]);
        setNeedsCategories(true);
      }
    } catch (e) {
      if (errorKind(e) === 'session') onLock('session');
      else setError(e);
    } finally {
      setLoading(false);
    }
  }, [onLock]);

  useEffect(() => {
    load();
  }, [load]);

  // Back / Forward buttons
  useEffect(() => {
    const onHash = () => setPage((p) => (p.name === pageFromHash() ? p : { name: pageFromHash(), params: {} }));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Online / offline bar
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Auto-lock after inactivity
  useEffect(() => {
    if (!autoLock) return undefined;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onLock('idle'), autoLock * 60000);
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
    const cats = makeCrud('categories', setCategories);
    return {
    tx: {
      ...tx,
      // deleting shows an "Undo" bar for a few seconds
      remove: async (id) => {
        const row = txsRef.current.find((x) => x.id === id);
        await tx.remove(id);
        if (row) setUndo({ row, key: Date.now() });
      },
      restore: async (row) => {
        const { data, error: e } = await supabase.from('transactions').insert(row).select().single();
        if (e) throw e;
        setTxs((p) => [...p, data]);
      },
      setCategory: async (ids, categoryId) => {
        for (let i = 0; i < ids.length; i += 200) {
          const { error: e } = await supabase.from('transactions').update({ category_id: categoryId }).in('id', ids.slice(i, i + 200));
          if (e) throw e;
        }
        const set = new Set(ids);
        setTxs((p) => p.map((x) => (set.has(x.id) ? { ...x, category_id: categoryId } : x)));
      },
    },
    categories: {
      ...cats,
      remove: async (id) => {
        await cats.remove(id);
        setTxs((p) => p.map((x) => (x.category_id === id ? { ...x, category_id: null } : x)));
      },
    },
    accounts: makeCrud('accounts', setAccounts),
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
    };
  }, []);

  const active = useMemo(() => activeAccounts(accounts), [accounts]);
  const chips = useMemo(() => buildChips(txs), [txs]);
  const missingCount = useMemo(() => txs.filter(isMissingNote).length, [txs]);
  const nav = (name, params = {}) => {
    setPage({ name, params });
    if (pageFromHash() !== name) window.location.hash = `/${name}`;
    window.scrollTo(0, 0);
  };
  // with no accounts yet there is nothing to protect, and the first one has to be created
  const canEdit = editMode || accounts.length === 0;
  const openEntry = (initial = null) => { if (canEdit) setModal({ initial, key: Date.now() }); };
  const toggleEdit = () => {
    if (editMode) {
      setModal(null);
      setUndo(null);
    }
    setEditMode(!editMode);
  };

  const common = { canEdit, txs, accounts, active, categories, month, api, openEntry, chips, nav, openSummary: (m) => setSummary(m || month) };
  let content;
  if (loading) {
    content = <SkeletonFor page={page.name} />;
  } else if (error) {
    content = <LoadError error={error} onRetry={load} />;
  } else if (!PAGE_TITLES[page.name]) {
    content = <ErrorScreen kind="notfound" onHome={() => nav('dashboard')} />;
  } else if (accounts.length === 0 && page.name !== 'settings') {
    content = <Accounts {...common} firstRun />;
  } else {
    switch (page.name) {
      case 'log':
        content = <Log key={JSON.stringify(page.params)} {...common} params={page.params} />;
        break;
      case 'insights':
        content = <Insights {...common} />;
        break;
      case 'accounts':
        content = <Accounts {...common} />;
        break;
      case 'import':
        content = <ImportExport {...common} />;
        break;
      case 'settings':
        content = <Settings {...common} needsCategories={needsCategories} autoLock={autoLock} setAutoLock={setAutoLock} onLock={onLock} />;
        break;
      default:
        content = <Dashboard {...common} missingCount={missingCount} />;
    }
  }

  const editing = modal?.initial?.id;

  return (
    <div className={`layout ${editMode ? 'editing' : ''}`}>
      <Sidebar page={page.name} nav={nav} missingCount={missingCount} onLock={() => onLock('manual')} autoLock={autoLock} />
      <main className="main">
        <Topbar
          title={PAGE_TITLES[page.name] || 'Not found'}
          month={month}
          setMonth={setMonth}
          onAdd={!canEdit || loading || error || active.length === 0 ? null : () => openEntry()}
          editMode={editMode}
          onToggleEdit={loading || error || accounts.length === 0 ? null : toggleEdit}
          onLock={() => onLock('manual')}
          showMonth={['dashboard', 'log', 'insights'].includes(page.name)}
        />
        {!online && !error && (
          <div className="banner warn" role="status">
            You're offline. You can look around, but new entries can't be saved until the internet is back.
          </div>
        )}
        {isDemo && <div className="banner warn" role="status">Demo: sample data only. Lock to leave.</div>}
        {needsCategories && !loading && !error && (
          <div className="banner warn">
            Categories need a small database update: run <code>supabase/migrations/003_categories.sql</code> in Supabase → SQL Editor, then reload.
          </div>
        )}
        <ErrorBoundary key={page.name}>{content}</ErrorBoundary>
      </main>

      {canEdit && active.length > 0 && !loading && !error && <button className="fab" onClick={() => openEntry()} aria-label="Add entry">+</button>}

      {modal && (
        <Modal title={editing ? 'Edit entry' : 'Add entry'} onClose={() => setModal(null)}>
          <EntryForm
            key={modal.key}
            initial={modal.initial}
            accounts={accounts}
            txs={txs}
            categories={categories}
            chips={chips}
            onSave={async (row) => {
              if (editing) await api.tx.update(modal.initial.id, row);
              else await api.tx.add(row);
              setModal(null);
            }}
            onSaveAnother={editing ? null : async (row) => { await api.tx.add(row); }}
            onDelete={editing ? async () => {
              await api.tx.remove(modal.initial.id);
              setModal(null);
            } : null}
            onCancel={() => setModal(null)}
          />
        </Modal>
      )}

      {summary && <MonthSummary txs={txs} accounts={accounts} categories={categories} month={summary} onClose={() => setSummary(null)} />}

      {undo && <UndoBar key={undo.key} row={undo.row} onUndo={() => api.tx.restore(undo.row)} onDone={() => setUndo(null)} />}
    </div>
  );
}

function UndoBar({ row, onUndo, onDone }) {
  const [busy, setBusy] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), 7000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="toast" role="status">
      <span>Deleted {money(row.amount)}{row.note ? ` · ${row.note}` : ''}</span>
      <button
        className="toast-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onUndo();
          } catch (e) {
            window.alert(`Could not undo. ${friendlyMessage(e)}`);
          }
          onDone();
        }}
      >
        {busy ? 'Restoring…' : 'Undo'}
      </button>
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
