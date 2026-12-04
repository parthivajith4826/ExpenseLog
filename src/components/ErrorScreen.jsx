import { Component, useEffect, useState } from 'react';
import { AlertTriangle, Bug, Check, Copy, Database, FileQuestion, RefreshCw, WifiOff } from 'lucide-react';
import { errorDetails, errorKind } from '../errors';
import { SUPABASE_PROJECT_URL } from '../supabase';

const SCREENS = {
  offline: {
    icon: WifiOff, tone: 'amber', tag: 'No internet',
    title: "You're offline",
    text: 'Check Wi-Fi or mobile data. The app tries again by itself when the connection is back.',
    safe: 'Nothing was lost',
  },
  unreachable: {
    icon: Database, tone: 'amber', tag: 'Database not answering',
    title: "Can't reach the database",
    text: 'Free Supabase projects pause after about a week with no use. Open Supabase and press Restore, then try again here.',
    safe: 'All entries are still there',
  },
  update: {
    icon: Database, tone: 'blue', tag: 'Update needed',
    title: 'One database step left',
    text: 'The database is older than the app. In Supabase → SQL Editor, run the files in supabase/migrations (002, then 003), then reload.',
    safe: 'Nothing was changed',
  },
  server: {
    icon: AlertTriangle, tone: 'red', tag: 'Could not load',
    title: "Your entries didn't load",
    text: 'The database answered with an error. Try again; if it keeps happening, copy the details.',
    safe: 'Nothing was changed',
  },
  crash: {
    icon: Bug, tone: 'red', tag: 'Something broke',
    title: 'This page crashed',
    text: 'A bug stopped this page. Reloading usually fixes it.',
    safe: 'Your saved data is safe',
  },
  notfound: {
    icon: FileQuestion, tone: 'grey', tag: 'Page not found',
    title: "This page doesn't exist",
    text: 'The link may be old or mistyped.',
    safe: '',
  },
};

/** A full error screen: what happened, whether the data is safe, one clear next step. */
export default function ErrorScreen({ kind, error, onRetry, onHome, compact }) {
  const k = SCREENS[kind] ? kind : 'server';
  const s = SCREENS[k];
  const Icon = s.icon;
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  // offline: retry as soon as the connection is back
  useEffect(() => {
    if (k !== 'offline' || !onRetry) return undefined;
    window.addEventListener('online', onRetry);
    return () => window.removeEventListener('online', onRetry);
  }, [k, onRetry]);

  async function retry() {
    setBusy(true);
    try {
      await onRetry();
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(errorDetails(error));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className={`error-screen ${compact ? 'compact' : ''}`} role="alert">
      <div className="error-card">
        <span className={`error-icon ${s.tone}`}><Icon size={24} /></span>
        <span className="error-tag">{s.tag}</span>
        <h2>{s.title}</h2>
        <p>{s.text}</p>
        {s.safe && <span className="error-safe"><Check size={13} /> {s.safe}</span>}
        <div className="error-actions">
          {k === 'unreachable' && SUPABASE_PROJECT_URL && (
            <a className="btn primary" href={SUPABASE_PROJECT_URL} target="_blank" rel="noreferrer">Open Supabase</a>
          )}
          {k === 'crash' && <button className="btn primary" onClick={() => window.location.reload()}><RefreshCw size={15} /> Reload the page</button>}
          {k === 'notfound' && onHome && <button className="btn primary" onClick={onHome}>Go to Dashboard</button>}
          {onRetry && !['crash', 'notfound'].includes(k) && (
            <button className={`btn ${k === 'unreachable' ? 'ghost' : 'primary'}`} onClick={retry} disabled={busy}>
              <RefreshCw size={15} className={busy ? 'spin' : ''} /> {busy ? 'Trying…' : k === 'update' ? 'I did it, reload' : 'Try again'}
            </button>
          )}
          {error && ['server', 'crash', 'update'].includes(k) && (
            <button className="btn ghost" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy error details'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Pick the screen from the error itself. */
export function LoadError({ error, onRetry }) {
  return <ErrorScreen kind={errorKind(error)} error={error} onRetry={onRetry} />;
}

/** Catches a crash inside one page so the rest of the app keeps working. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }
  render() {
    if (this.state.error) return <ErrorScreen kind="crash" error={this.state.error} />;
    return this.props.children;
  }
}
