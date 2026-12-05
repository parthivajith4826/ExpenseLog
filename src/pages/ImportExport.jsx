import { useState } from 'react';
import { Download, Upload, AlertTriangle } from 'lucide-react';
import { Segmented } from '../components/ui';
import { XLSX, buildBackup, entriesCsv, parseBackup, parseSheet } from '../excel';
import { balances, money, nextColor, round2, sortAccounts, todayISO } from '../utils';
import { friendlyMessage } from '../errors';

const NEW = '__new__';
const SKIP = '';

function matchAccount(name, accounts) {
  const n = name.trim().toLowerCase();
  const exact = accounts.find((a) => a.name.toLowerCase() === n);
  if (exact) return exact.id;
  const partial = accounts.find((a) => n.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(n));
  return partial ? partial.id : NEW;
}

export default function ImportExport({ txs, accounts, categories = [], api, canEdit }) {
  const [plan, setPlan] = useState(null); // { mode: 'backup' | 'sheets', ... }
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const sortedAccounts = [...accounts].sort(sortAccounts);

  // ---- export ----
  function exportXlsx() {
    XLSX.writeFile(buildBackup(txs, sortedAccounts, categories), `expense-log-${todayISO()}.xlsx`);
  }
  function exportCsv() {
    const url = URL.createObjectURL(new Blob([entriesCsv(txs, sortedAccounts, categories)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-log-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---- import ----
  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMsg('');
    setFileName(file.name);
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const rowsOf = (name) => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });

    // 1. A backup made by this app
    for (const name of wb.SheetNames) {
      const items = parseBackup(rowsOf(name));
      if (items) {
        const names = [...new Set(items.flatMap((x) => [x.account, x.toAccount]).filter(Boolean))];
        setPlan({ mode: 'backup', items, mapping: Object.fromEntries(names.map((n) => [n, matchAccount(n, accounts)])) });
        return;
      }
    }
    // 2. A hand-made sheet: one sheet per person
    const sheets = wb.SheetNames.map((name) => ({ name, items: parseSheet(rowsOf(name)) }))
      .filter((s) => s.items.some((x) => x.kind === 'tx'));
    if (!sheets.length) {
      setMsg('No entries found in this file.');
      return;
    }
    setPlan({ mode: 'sheets', sheets, mapping: Object.fromEntries(sheets.map((s) => [s.name, matchAccount(s.name, accounts)])) });
  }

  const setMapping = (key, value) => setPlan((p) => ({ ...p, mapping: { ...p.mapping, [key]: value } }));
  const updateItem = (si, id, patch) => setPlan((p) => ({
    ...p,
    sheets: p.sheets.map((sh, i) => {
      if (i !== si) return sh;
      const target = sh.items.find((x) => x.id === id);
      return {
        ...sh,
        items: sh.items.map((x) => {
          if (x.id === id) return { ...x, ...patch, ...(patch.date ? { suspect: false } : {}) };
          // changing the date of the first row of a day moves the rest of that day too
          if (patch.date && target?.head && x.kind === 'tx' && x.group === target.group) return { ...x, date: patch.date };
          return x;
        }),
      };
    }),
  }));

  // rows ready to import, with the account *name key* they belong to
  const pending = !plan ? [] : plan.mode === 'backup'
    ? plan.items.filter((x) => plan.mapping[x.account] !== SKIP && (x.type !== 'transfer' || plan.mapping[x.toAccount] !== SKIP))
    : plan.sheets.flatMap((s) => (plan.mapping[s.name] === SKIP ? [] : s.items.filter((x) => x.kind === 'tx' && x.include).map((x) => ({ ...x, account: s.name }))));

  async function doImport() {
    if (!pending.length) return;
    if (txs.length && !window.confirm(`You already have ${txs.length} entries. Importing adds ${pending.length} more (duplicates are possible). Continue?`)) return;
    setBusy(true);
    setMsg('');
    try {
      // create the accounts that don't exist yet
      const ids = {};
      let created = [...accounts];
      for (const [key, value] of Object.entries(plan.mapping)) {
        if (value === NEW && pending.some((x) => x.account === key || x.toAccount === key)) {
          const a = await api.accounts.add({ name: key, color: nextColor(created), sort_order: created.length + 1 });
          created = [...created, a];
          ids[key] = a.id;
        } else ids[key] = value;
      }
      const catId = Object.fromEntries(categories.map((c) => [c.name.toLowerCase(), c.id]));
      const n = await api.addMany(pending.map((x) => ({
        date: x.date,
        account_id: ids[x.account],
        to_account_id: x.type === 'transfer' ? ids[x.toAccount] : null,
        type: x.type,
        amount: round2(x.amount),
        note: x.note || null,
        ...(categories.length ? { category_id: (x.type === 'out' && catId[(x.category || '').toLowerCase()]) || null } : {}),
      })));
      setMsg(`Imported ${n} entries.`);
      setPlan(null);
    } catch (e) {
      setMsg(`Import failed. ${friendlyMessage(e)}`);
    } finally {
      setBusy(false);
    }
  }

  const MapSelect = ({ name }) => (
    <select className="input" value={plan.mapping[name]} onChange={(e) => setMapping(name, e.target.value)}>
      {sortedAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (archived)' : ''}</option>)}
      <option value={NEW}>+ New account “{name}”</option>
      <option value={SKIP}>Skip</option>
    </select>
  );

  return (
    <div className="page">
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2><Download size={16} /> Export (backup)</h2></div>
          <p className="muted small">
            Download all {txs.length} entries. The Excel file has an <b>Entries</b> sheet that can be imported back here,
            plus one sheet per account with a running balance. Bank total now: {money(balances(txs).total)}.
          </p>
          <div className="form-row">
            <button className="btn primary" onClick={exportXlsx} disabled={!txs.length}>Download Excel (.xlsx)</button>
            <button className="btn ghost" onClick={exportCsv} disabled={!txs.length}>Download CSV</button>
          </div>
        </section>

        {canEdit && <section className="card">
          <div className="card-head"><h2><Upload size={16} /> Import</h2></div>
          <p className="muted small">
            Choose a backup made by this app, or a hand-made sheet (date, amount, note, one sheet per person).
            Nothing is saved until you check the preview and press Import.
          </p>
          <label className="btn ghost file-btn">
            Choose Excel file
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} hidden />
          </label>
          {fileName && <span className="muted small" style={{ marginLeft: 8 }}>{fileName}</span>}
          {msg && <div className="form-saved">{msg}</div>}
        </section>}
      </div>

      {canEdit && plan && (
        <section className="card import-help">
          <b>{plan.mode === 'backup' ? 'Backup file: match the accounts' : 'Check the preview'}</b>
          {plan.mode === 'backup' ? (
            <div className="map-list">
              {Object.keys(plan.mapping).map((name) => (
                <div key={name} className="form-row">
                  <span className="grow">“{name}” · {plan.items.filter((x) => x.account === name).length} entries</span>
                  <MapSelect name={name} />
                </div>
              ))}
            </div>
          ) : (
            <ul>
              <li>Choose which account each sheet belongs to.</li>
              <li>Mark money that came in with <b>Received</b>. The first row is the opening balance, and big amounts with no note are guessed as Received.</li>
              <li>Grey rows are your sheet's own "Total" rows. Compare them with the <b>Balance</b> column to check the choices.</li>
              <li>Rows with <AlertTriangle size={12} /> come right after an empty row. They may be a total you typed. Untick them if so.</li>
            </ul>
          )}
          <div className="form-row">
            <span className="grow" />
            <button className="btn ghost" onClick={() => setPlan(null)}>Cancel</button>
            <button className="btn primary" disabled={busy || !pending.length} onClick={doImport}>
              {busy ? 'Importing…' : `Import ${pending.length} entries`}
            </button>
          </div>
        </section>
      )}

      {canEdit && plan?.mode === 'sheets' && plan.sheets.map((sh, si) => (
        <SheetPreview key={sh.name} sheet={sh} si={si} updateItem={updateItem} mapSelect={<MapSelect name={sh.name} />} skipped={plan.mapping[sh.name] === SKIP} />
      ))}
    </div>
  );
}

function SheetPreview({ sheet, si, updateItem, mapSelect, skipped }) {
  let running = 0;
  const count = sheet.items.filter((x) => x.kind === 'tx' && x.include).length;
  return (
    <section className="card">
      <div className="card-head">
        <h2>Sheet “{sheet.name}” · {count} entries</h2>
        <div className="form-row"><span className="small muted">Goes to:</span>{mapSelect}</div>
      </div>
      {!skipped && (
        <div className="table-scroll">
          <table className="table preview">
            <thead>
              <tr><th /><th>Row</th><th>Date</th><th className="right">Amount</th><th>Note</th><th>Type</th><th className="right">Balance</th></tr>
            </thead>
            <tbody>
              {sheet.items.map((x) => {
                if (x.kind === 'marker') {
                  return (
                    <tr key={`m${x.excelRow}`} className="marker">
                      <td />
                      <td>{x.excelRow}</td>
                      <td colSpan={4}>Your sheet says: <b>{x.label}</b> = {String(x.value)}</td>
                      <td className="right"><b>{money(running)}</b></td>
                    </tr>
                  );
                }
                if (x.include) running = round2(running + (x.type === 'in' ? x.amount : -x.amount));
                return (
                  <tr key={x.id} className={x.include ? '' : 'excluded'}>
                    <td><input type="checkbox" checked={x.include} onChange={(e) => updateItem(si, x.id, { include: e.target.checked })} /></td>
                    <td className="nowrap">{x.excelRow} {x.gap && <AlertTriangle size={12} className="warn-icon" />}</td>
                    <td className="nowrap">
                      <input className={`input date-input ${x.suspect ? 'bad' : ''}`} type="date" value={x.date} onChange={(e) => updateItem(si, x.id, { date: e.target.value })} />
                      {x.fixed && <span className="pill green">fixed</span>}
                      {x.suspect && <span className="pill red">check</span>}
                    </td>
                    <td className="right">{money(x.amount)}</td>
                    <td><input className="input note-input" value={x.note} placeholder="—" onChange={(e) => updateItem(si, x.id, { note: e.target.value })} /></td>
                    <td>
                      <Segmented small options={[['out', 'Spent', '#e5484d'], ['in', 'Received', '#5c9a12']]} value={x.type} onChange={(v) => updateItem(si, x.id, { type: v })} />
                    </td>
                    <td className={`right ${running < 0 ? 'neg' : ''}`}>{x.include ? money(running) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
