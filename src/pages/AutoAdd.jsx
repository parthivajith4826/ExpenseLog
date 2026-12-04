import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, ImagePlus, MessageSquare, RefreshCw, Smartphone, AlertTriangle } from 'lucide-react';
import { parseMoneyText, readImageText } from '../parse';
import { AccountPicker, Empty, Segmented } from '../components/ui';
import { dayLabel, findDuplicate, money, round2, todayISO } from '../utils';

let draftSeq = 0;
function makeDraft(raw, source, label, lines) {
  draftSeq += 1;
  return { key: `d${draftSeq}`, raw, source, label, ...parseMoneyText(raw, { lines }) };
}

export default function AutoAdd({ txs, active, api, inbox, params, nav }) {
  const [drafts, setDrafts] = useState(() => (params.shared ? [makeDraft(params.shared, 'shared', 'Shared to the app')] : []));
  const [text, setText] = useState('');
  const [ocr, setOcr] = useState(null); // { name, progress }
  const [ocrError, setOcrError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const fileRef = useRef(null);

  const phoneItems = useMemo(
    () => inbox.map((i) => ({ key: i.id, inboxId: i.id, raw: i.raw_text, source: 'sms', label: `From your phone · ${new Date(i.received_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`, ...parseMoneyText(i.raw_text) })),
    [inbox],
  );

  const readScreenshots = useCallback(async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    setOcrError('');
    for (const file of images) {
      setOcr({ name: file.name || 'screenshot', progress: 0 });
      try {
        const { text: raw, lines } = await readImageText(file, (p) => setOcr({ name: file.name || 'screenshot', progress: p }));
        setDrafts((d) => [makeDraft(raw, 'screenshot', `Screenshot · ${file.name || 'pasted image'}`, lines), ...d]);
      } catch (e) {
        setOcrError(`Could not read ${file.name || 'the image'}: ${e.message || e}`);
      }
    }
    setOcr(null);
  }, []);

  // Ctrl+V a screenshot anywhere on this page
  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])];
      if (files.some((f) => f.type.startsWith('image/'))) {
        e.preventDefault();
        readScreenshots(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [readScreenshots]);

  function readText() {
    const parts = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean); // several messages: blank line between
    setDrafts((d) => [...parts.map((p) => makeDraft(p, 'paste', 'Pasted message')), ...d]);
    setText('');
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await api.inbox.refresh();
    } catch (e) {
      window.alert(e.message);
    } finally {
      setRefreshing(false);
    }
  }

  const removeDraft = (key) => setDrafts((d) => d.filter((x) => x.key !== key));

  return (
    <div className="page narrow">
      {/* ---------- Phone ---------- */}
      <section className="card">
        <div className="card-head">
          <h2><Smartphone size={16} /> From your phone</h2>
          <button className="btn ghost sm" onClick={refresh} disabled={refreshing}><RefreshCw size={13} /> {refreshing ? 'Checking…' : 'Check now'}</button>
        </div>
        {phoneItems.length === 0 ? (
          <Empty>
            No new bank messages.
            <div className="muted small" style={{ marginTop: 6 }}>
              To get them here automatically, set up the phone link in <button className="link-btn inline" onClick={() => nav('settings')}>Settings → Bank SMS</button>.
            </div>
          </Empty>
        ) : (
          <div className="drafts">
            {phoneItems.map((d) => (
              <DraftCard
                key={d.key}
                draft={d}
                accounts={active}
                txs={txs}
                onAdd={async (row) => {
                  const t = await api.tx.add(row);
                  await api.inbox.resolve(d.inboxId, { status: 'added', transaction_id: t.id });
                }}
                onIgnore={() => api.inbox.resolve(d.inboxId, { status: 'ignored' })}
              />
            ))}
          </div>
        )}
      </section>

      {/* ---------- Paste / screenshot ---------- */}
      <section className="card">
        <div className="card-head"><h2><ClipboardPaste size={16} /> Paste a message or add a screenshot</h2></div>
        <div className="auto-inputs">
          <div className="paste-box">
            <textarea
              className="input"
              rows={4}
              placeholder={'Paste a bank SMS here, e.g.\nRs.500.00 debited from A/c XX1234 on 03-12-26 to VPA riju@okaxis…\n\n(Several messages? Leave an empty line between them.)'}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn primary" onClick={readText} disabled={!text.trim()}><MessageSquare size={15} /> Read message</button>
          </div>
          <div
            className="drop-box"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); readScreenshots(e.dataTransfer.files); }}
          >
            <ImagePlus size={26} />
            <b>Add payment screenshots</b>
            <span className="muted small">GPay, PhonePe, Paytm or bank app. Tap to choose, drag them here, or press Ctrl+V.</span>
            <span className="muted small">The image is read on this device and never uploaded.</span>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { readScreenshots(e.target.files); e.target.value = ''; }} />
          </div>
        </div>
        {ocr && (
          <div className="ocr-progress">
            Reading {ocr.name}… {ocr.progress}%
            <div className="bar"><span style={{ width: `${ocr.progress}%` }} /></div>
            <span className="muted small">The first screenshot takes a little longer (the reader is downloaded once).</span>
          </div>
        )}
        {ocrError && <div className="form-error">{ocrError}</div>}

        {drafts.length > 0 && (
          <div className="drafts">
            {drafts.map((d) => (
              <DraftCard
                key={d.key}
                draft={d}
                accounts={active}
                txs={txs}
                onAdd={async (row) => { await api.tx.add(row); removeDraft(d.key); }}
                onIgnore={() => removeDraft(d.key)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function DraftCard({ draft, accounts, txs, onAdd, onIgnore }) {
  const remembered = localStorage.getItem('lastAccount');
  const [amount, setAmount] = useState(draft.amount ? String(draft.amount) : '');
  const [type, setType] = useState(draft.type);
  const [date, setDate] = useState(draft.date);
  const [accountId, setAccountId] = useState(accounts.find((a) => a.id === remembered)?.id || accounts[0]?.id || '');
  const [note, setNote] = useState('');
  const [showRaw, setShowRaw] = useState(!draft.amount);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const noteRef = useRef(null);

  const value = round2(amount);
  const dup = findDuplicate(txs, { amount: value, type, date });
  const otherAmounts = draft.amounts.filter((a) => a !== value);

  async function add() {
    if (!(value > 0)) return setErr('Enter the amount');
    if (!accountId) return setErr('Add an account first');
    setBusy(true);
    setErr('');
    try {
      localStorage.setItem('lastAccount', accountId);
      await onAdd({ date, account_id: accountId, to_account_id: null, type, amount: value, note: note.trim() || null });
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  async function ignore() {
    setBusy(true);
    try {
      await onIgnore();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div className={`draft ${draft.isPayment ? '' : 'not-payment'}`}>
      <div className="draft-head">
        <span className="muted small">{draft.label}</span>
        <button className="link-btn inline small" onClick={() => setShowRaw(!showRaw)}>{showRaw ? 'Hide text' : 'Show text'}</button>
      </div>
      {showRaw && <pre className="raw">{draft.raw || '(no text found)'}</pre>}
      {!draft.isPayment && (
        <div className="draft-warn"><AlertTriangle size={14} /> This doesn't look like a payment (OTP, reminder or request). Ignore it unless money really moved.</div>
      )}

      <div className="form-row">
        <div className="amount-field small" style={{ borderColor: type === 'in' ? 'var(--green)' : 'var(--red)' }}>
          <span>₹</span>
          <input type="number" inputMode="decimal" step="0.01" min="0" value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value)} />
        </div>
        <Segmented options={[['out', 'Spent', '#e5484d'], ['in', 'Received', '#5c9a12']]} value={type} onChange={setType} />
        <input className="input" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
      </div>
      {otherAmounts.length > 0 && (
        <div className="chips">
          <span className="muted small">Other amounts found:</span>
          {otherAmounts.map((a) => <button key={a} type="button" className="chip" onClick={() => setAmount(String(a))}>{money(a)}</button>)}
        </div>
      )}

      <div className="form-row">
        <AccountPicker accounts={accounts} value={accountId} onChange={setAccountId} />
      </div>
      <div className="form-row">
        <input
          ref={noteRef}
          className="input grow"
          placeholder="Note: what was it for?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        {draft.party && !note && (
          <button type="button" className="chip" onClick={() => { setNote(draft.party); noteRef.current?.focus(); }} title="Use the name from the message">
            {draft.party}
          </button>
        )}
      </div>

      {dup && (
        <div className="draft-warn">
          <AlertTriangle size={14} /> Already added? {money(dup.amount)} on {dayLabel(dup.date)}{dup.note ? ` (${dup.note})` : ''} is in your log.
        </div>
      )}
      {err && <div className="form-error">{err}</div>}

      <div className="form-actions">
        <span className="grow" />
        <button className="btn ghost" onClick={ignore} disabled={busy}>Ignore</button>
        <button className="btn primary" onClick={add} disabled={busy || !(value > 0)}>{busy ? 'Adding…' : `Add ${value > 0 ? money(value) : ''}`}</button>
      </div>
    </div>
  );
}
