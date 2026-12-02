import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Upload, AlertTriangle } from 'lucide-react';
import { Segmented } from '../components/ui';
import { PEOPLE, balances, guessCategory, money, otherPerson, pad, round2, sortAsc, todayISO } from '../utils';

// ---------------- Excel parsing ----------------
// Your sheet: column A = date (only on the first row of a day), B = amount, C = note.
// Rows like "Total" are kept as reference markers so you can compare with the app's running balance.

const iso = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
const validDate = ({ y, m, d }) => m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 2000;

function readDateCell(a) {
  if (typeof a === 'number') {
    const p = XLSX.SSF.parse_date_code(a);
    return p ? { y: p.y, m: p.m, d: p.d } : null;
  }
  if (typeof a === 'string') {
    const m = a.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/); // dd-mm-yyyy
    if (m) return { y: Number(m[3]), m: Number(m[2]), d: Number(m[1]) };
  }
  return null;
}

function parseSheet(rows) {
  const items = [];
  let lastGood = null; // last trusted date (YYYY-MM-DD)
  let groupDate = null;
  let group = 0;
  let prevBlank = false;

  rows.forEach((row = [], i) => {
    const [a, b, c] = row;
    const excelRow = i + 1;
    const blank = row.every((v) => v === null || v === undefined || v === '');
    if (blank) {
      prevBlank = true;
      return;
    }

    const dateParts = readDateCell(a);

    // Text in column A that is not a date: "Total", "date", "Grant Total"...
    if (!dateParts && typeof a === 'string' && a.trim()) {
      if (b !== null && b !== undefined && b !== '') items.push({ kind: 'marker', excelRow, label: a.trim(), value: b });
      prevBlank = false;
      return;
    }
    // Column B is text, e.g. "25.19(difference)"
    if (typeof b !== 'number') {
      if (typeof b === 'string' && b.trim()) items.push({ kind: 'marker', excelRow, label: 'Note in sheet', value: b });
      prevBlank = false;
      return;
    }

    let fixed = false;
    let suspect = false;
    let head = false;
    if (dateParts && validDate(dateParts)) {
      let d = iso(dateParts);
      // Excel sometimes reads 01-10 as 10-Jan instead of 1-Oct. If the date jumps backwards, try swapping day and month.
      if (lastGood && d < lastGood && dateParts.d <= 12) {
        const swapped = iso({ y: dateParts.y, m: dateParts.d, d: dateParts.m });
        if (swapped >= lastGood) {
          d = swapped;
          fixed = true;
        }
      }
      if (lastGood && d < lastGood) suspect = true;
      else lastGood = d;
      group += 1;
      groupDate = d;
      head = true;
    }

    items.push({
      kind: 'tx',
      id: `r${excelRow}`,
      excelRow,
      group,
      head,
      date: groupDate,
      amount: round2(b),
      note: c === null || c === undefined ? '' : String(c).trim(),
      type: 'out',
      include: b > 0,
      fixed,
      suspect,
      gap: prevBlank && !head, // a number right after an empty row: might be a running total
    });
    prevBlank = false;
  });

  // Rows before the first date get the first date.
  const first = items.find((x) => x.kind === 'tx' && x.date)?.date || todayISO();
  items.forEach((x) => { if (x.kind === 'tx' && !x.date) x.date = first; });

  // Guesses: first row is the opening balance; big amounts with no note are usually money received (salary).
  const txItems = items.filter((x) => x.kind === 'tx');
  if (txItems[0]) {
    txItems[0].type = 'in';
    if (!txItems[0].note) txItems[0].note = 'Opening balance';
  }
  txItems.forEach((x) => { if (x.amount >= 20000 && !x.note) x.type = 'in'; });
  return items;
}

function guessPerson(name) {
  const n = name.toLowerCase();
  if (n.includes('parthiv')) return 'parthiv';
  if (n.includes('ajith')) return 'ajith';
  return '';
}

// ---------------- Export ----------------
function rowsFor(list) {
  return list.map((t) => {
    const a = Number(t.amount);
    return {
      Date: t.date,
      Person: PEOPLE[t.person].name,
      Type: t.type === 'in' ? 'Received' : t.type === 'out' ? 'Spent' : `Transfer to ${PEOPLE[otherPerson(t.person)].name}`,
      Amount: a,
      Note: t.note || '',
      Category: t.category || '',
    };
  });
}

function personRows(txs, p) {
  let running = 0;
  return txs
    .filter((t) => t.person === p || (t.type === 'transfer' && otherPerson(t.person) === p))
    .map((t) => {
      const a = Number(t.amount);
      let signed = 0;
      if (t.type === 'in') signed = a;
      else if (t.type === 'out') signed = -a;
      else signed = t.person === p ? -a : a;
      running = round2(running + signed);
      return { Date: t.date, Amount: signed, Note: t.note || '', Category: t.category || '', Type: t.type, Balance: running };
    });
}

export default function ImportExport({ txs, api }) {
  const [sheets, setSheets] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const sorted = useMemo(() => [...txs].sort(sortAsc), [txs]);

  // ---- export ----
  function exportXlsx() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsFor(sorted)), 'All');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(personRows(sorted, 'parthiv')), 'Parthiv');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(personRows(sorted, 'ajith')), 'Ajith');
    XLSX.writeFile(wb, `expense-log-${todayISO()}.xlsx`);
  }
  function exportCsv() {
    const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rowsFor(sorted)));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-log-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---- import ----
  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg('');
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    setSheets(wb.SheetNames.map((name) => ({
      name,
      person: guessPerson(name),
      items: parseSheet(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true })),
    })));
    e.target.value = '';
  }

  const updateSheet = (si, patch) => setSheets((s) => s.map((sh, i) => (i === si ? { ...sh, ...patch } : sh)));
  const updateItem = (si, id, patch) => setSheets((s) => s.map((sh, i) => {
    if (i !== si) return sh;
    const target = sh.items.find((x) => x.id === id);
    return {
      ...sh,
      items: sh.items.map((x) => {
        if (x.id === id) return { ...x, ...patch, ...(patch.date ? { suspect: false } : {}) };
        // Changing the date of the first row of a day also moves the rest of that day.
        if (patch.date && target?.head && x.kind === 'tx' && x.group === target.group) return { ...x, date: patch.date };
        return x;
      }),
    };
  }));

  const ready = sheets?.filter((s) => s.person) || [];
  const toImport = ready.flatMap((s) => s.items.filter((x) => x.kind === 'tx' && x.include).map((x) => ({ ...x, person: s.person })));

  async function doImport() {
    if (!toImport.length) return;
    if (txs.length && !window.confirm(`You already have ${txs.length} entries. Importing adds ${toImport.length} more (duplicates are possible). Continue?`)) return;
    setBusy(true);
    setMsg('');
    try {
      const n = await api.addMany(toImport.map((x) => ({
        date: x.date,
        person: x.person,
        type: x.type,
        amount: x.amount,
        note: x.note || null,
        category: guessCategory(x.note, x.type),
      })));
      setMsg(`Imported ${n} entries. Check the Dashboard!`);
      setSheets(null);
    } catch (e) {
      setMsg(`Import failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  const bal = balances(txs);

  return (
    <div className="page">
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2><Download size={16} /> Export</h2></div>
          <p className="muted small">Download all {txs.length} entries as a backup. The Excel file has three sheets: All, Parthiv and Ajith (each with a running balance).</p>
          <div className="form-row">
            <button className="btn primary" onClick={exportXlsx} disabled={!txs.length}>Download Excel (.xlsx)</button>
            <button className="btn ghost" onClick={exportCsv} disabled={!txs.length}>Download CSV</button>
          </div>
          <p className="muted small">Bank total right now: {money(bal.total)}</p>
        </section>

        <section className="card">
          <div className="card-head"><h2><Upload size={16} /> Import your Excel sheet</h2></div>
          <p className="muted small">
            Pick your old <b>Expense Sheet.xlsx</b>. Nothing is saved until you check the preview and press Import.
            Dates that Excel mixed up (like 10-Jan instead of 1-Oct) are fixed automatically and marked <span className="pill green">fixed</span>.
          </p>
          <label className="btn ghost file-btn">
            Choose Excel file
            <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} hidden />
          </label>
          {fileName && <span className="muted small" style={{ marginLeft: 8 }}>{fileName}</span>}
          {msg && <div className="form-saved">{msg}</div>}
        </section>
      </div>

      {sheets && (
        <>
          <section className="card import-help">
            <b>How to check the preview</b>
            <ul>
              <li>Pick who each sheet belongs to.</li>
              <li>Mark money that came <b>in</b> (salary, money received) with <b>Received</b>. The first row is set as the opening balance, and big amounts with no note are guessed as Received.</li>
              <li>Grey rows are your sheet's own "Total" rows. Compare them with the <b>App balance</b> column: if they match, the in/out choices above are right.</li>
              <li>Rows with <AlertTriangle size={12} /> come right after an empty row. They may be a total you typed, not a real expense. Untick them if so.</li>
            </ul>
            <div className="form-row">
              <span className="grow" />
              <button className="btn ghost" onClick={() => setSheets(null)}>Cancel</button>
              <button className="btn primary" disabled={busy || !toImport.length} onClick={doImport}>
                {busy ? 'Importing…' : `Import ${toImport.length} entries`}
              </button>
            </div>
          </section>

          {sheets.map((sh, si) => <SheetPreview key={sh.name} sheet={sh} si={si} updateSheet={updateSheet} updateItem={updateItem} />)}
        </>
      )}
    </div>
  );
}

function SheetPreview({ sheet, si, updateSheet, updateItem }) {
  let running = 0;
  const count = sheet.items.filter((x) => x.kind === 'tx' && x.include).length;
  return (
    <section className="card">
      <div className="card-head">
        <h2>Sheet “{sheet.name}” · {count} entries</h2>
        <div className="form-row">
          <span className="small muted">Belongs to:</span>
          <Segmented
            small
            options={[['', 'Skip'], ['parthiv', 'Parthiv', PEOPLE.parthiv.color], ['ajith', 'Ajith', PEOPLE.ajith.color]]}
            value={sheet.person}
            onChange={(v) => updateSheet(si, { person: v })}
          />
        </div>
      </div>
      {sheet.person && (
        <div className="table-scroll">
          <table className="table preview">
            <thead>
              <tr><th /><th>Row</th><th>Date</th><th className="right">Amount</th><th>Note</th><th>Type</th><th className="right">App balance</th></tr>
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
                      <input
                        className={`input date-input ${x.suspect ? 'bad' : ''}`}
                        type="date"
                        value={x.date}
                        onChange={(e) => updateItem(si, x.id, { date: e.target.value })}
                      />
                      {x.fixed && <span className="pill green">fixed</span>}
                      {x.suspect && <span className="pill red">check</span>}
                    </td>
                    <td className="right">{money(x.amount)}</td>
                    <td>
                      <input className="input note-input" value={x.note} placeholder="—" onChange={(e) => updateItem(si, x.id, { note: e.target.value })} />
                    </td>
                    <td>
                      <Segmented
                        small
                        options={[['out', 'Spent', '#e5484d'], ['in', 'Received', '#5c9a12']]}
                        value={x.type}
                        onChange={(v) => updateItem(si, x.id, { type: v })}
                      />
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
