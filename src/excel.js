// Excel helpers: read your old hand-made sheet, read/write the app's own backup file.
import * as XLSX from 'xlsx';
import { pad, round2, sortAsc, todayISO } from './utils';

export { XLSX };

// ---------------- Old hand-made sheet ----------------
// Column A = date (only on the first row of a day), B = amount, C = note.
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

export function parseSheet(rows) {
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

// ---------------- The app's own backup file ----------------
const BACKUP_HEADERS = ['Date', 'Account', 'Type', 'To account', 'Amount', 'Note', 'Category'];
const TYPE_LABEL = { in: 'Received', out: 'Spent', transfer: 'Transfer' };
const LABEL_TYPE = { received: 'in', spent: 'out', transfer: 'transfer', in: 'in', out: 'out' };

/** Rows of a backup sheet, or null if the sheet is not a backup. */
export function parseBackup(rows) {
  const head = (rows[0] || []).map((h) => String(h || '').trim().toLowerCase());
  const col = (name) => head.indexOf(name.toLowerCase());
  if (col('date') === -1 || col('account') === -1 || col('type') === -1 || col('amount') === -1) return null;
  const items = [];
  rows.slice(1).forEach((r, i) => {
    const rawDate = r[col('date')];
    let date = null;
    if (typeof rawDate === 'number') {
      const p = XLSX.SSF.parse_date_code(rawDate);
      if (p) date = iso({ y: p.y, m: p.m, d: p.d });
    } else if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) date = rawDate.trim();
    const type = LABEL_TYPE[String(r[col('type')] || '').trim().toLowerCase()];
    const amount = round2(r[col('amount')]);
    const account = String(r[col('account')] || '').trim();
    const toAccount = col('to account') === -1 ? '' : String(r[col('to account')] || '').trim();
    if (!date || !type || !(amount > 0) || !account || (type === 'transfer' && !toAccount)) return;
    items.push({
      kind: 'tx', id: `b${i + 2}`, excelRow: i + 2, date, type, amount, account, toAccount,
      note: col('note') === -1 ? '' : String(r[col('note')] || '').trim(), include: true,
      category: col('category') === -1 ? '' : String(r[col('category')] || '').trim(),
    });
  });
  return items;
}

/** Workbook with an "Entries" sheet (can be imported back) and one readable sheet per account. */
export function buildBackup(txs, accounts, categories = []) {
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]));
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
  const sorted = [...txs].sort(sortAsc);
  const wb = XLSX.utils.book_new();
  const entries = sorted.map((t) => ({
    Date: t.date,
    Account: byId[t.account_id]?.name || '',
    Type: TYPE_LABEL[t.type],
    'To account': t.type === 'transfer' ? byId[t.to_account_id]?.name || '' : '',
    Amount: Number(t.amount),
    Note: t.note || '',
    Category: catById[t.category_id]?.name || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(entries, { header: BACKUP_HEADERS }), 'Entries');
  for (const a of accounts) {
    let running = 0;
    const rows = sorted.filter((t) => t.account_id === a.id || t.to_account_id === a.id).map((t) => {
      const v = Number(t.amount);
      const signed = t.type === 'in' ? v : t.type === 'out' ? -v : t.account_id === a.id ? -v : v;
      running = round2(running + signed);
      return { Date: t.date, Amount: signed, Note: t.note || '', Balance: running };
    });
    const name = a.name.replace(/[\/?*[\]:]/g, ' ').slice(0, 31);
    if (!wb.SheetNames.includes(name)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
  }
  return wb;
}

export function entriesCsv(txs, accounts, categories = []) {
  const wb = buildBackup(txs, accounts, categories);
  return XLSX.utils.sheet_to_csv(wb.Sheets.Entries);
}
