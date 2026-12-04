// ---------- Accounts ----------
export const ACCOUNT_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];

export const sortAccounts = (a, b) => (a.sort_order - b.sort_order) || a.created_at.localeCompare(b.created_at);
export const activeAccounts = (accounts) => accounts.filter((a) => !a.archived).sort(sortAccounts);
export const accountById = (accounts) => Object.fromEntries(accounts.map((a) => [a.id, a]));
export const nextColor = (accounts) => ACCOUNT_COLORS.find((c) => !accounts.some((a) => a.color === c)) || ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length];

/** Does this entry touch the account (as sender or, for transfers, receiver)? */
export const touches = (t, accountId) => t.account_id === accountId || t.to_account_id === accountId;

// ---------- Quick-note buttons ----------
const DEFAULT_CHIPS = ['Tea', 'Food', 'Bus', 'Petrol', 'Groceries', 'Rent', 'Recharge', 'Medicine'];

export function buildChips(txs, max = 8) {
  const counts = new Map();
  for (const t of txs) {
    const n = (t.note || '').trim();
    if (!n || n.length > 20) continue;
    const k = n.toLowerCase();
    const cur = counts.get(k) || { label: n, count: 0 };
    cur.count += 1;
    counts.set(k, cur);
  }
  const top = [...counts.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count).map((c) => c.label);
  const seen = new Set();
  const out = [];
  for (const label of [...top, ...DEFAULT_CHIPS]) {
    const k = label.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(label);
    if (out.length >= max) break;
  }
  return out;
}

// ---------- Money ----------
const nf = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export function money(n, { sign = false } = {}) {
  const v = round2(n);
  const prefix = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${prefix}₹${nf.format(Math.abs(v))}`;
}

// ---------- Dates (local, as YYYY-MM-DD strings) ----------
export const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const monthOf = (iso) => (iso || '').slice(0, 7);
export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function monthLabel(key, short = false) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: short ? 'short' : 'long', year: 'numeric' });
}
export function dayLabel(iso, withYear = false) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}),
  });
}
export function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

// ---------- Calculations ----------
export const sortAsc = (a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || '');
export const sortDesc = (a, b) => sortAsc(b, a);
export const isMissingNote = (t) => !t.note || !t.note.trim();

/** Balance of every account, and the bank total. Optional: only entries before a date. */
export function balances(txs, { before } = {}) {
  const by = {};
  let total = 0;
  for (const t of txs) {
    if (before && t.date >= before) continue;
    const a = Number(t.amount);
    if (t.type === 'in') { by[t.account_id] = (by[t.account_id] || 0) + a; total += a; }
    else if (t.type === 'out') { by[t.account_id] = (by[t.account_id] || 0) - a; total -= a; }
    else if (t.type === 'transfer') {
      by[t.account_id] = (by[t.account_id] || 0) - a;
      by[t.to_account_id] = (by[t.to_account_id] || 0) + a;
    }
  }
  for (const k of Object.keys(by)) by[k] = round2(by[k]);
  return { by, total: round2(total) };
}

/** Money in / out / transfers per account for a list of entries. */
export function summarize(list) {
  const s = {};
  const get = (id) => (s[id] ||= { in: 0, out: 0, tin: 0, tout: 0 });
  for (const t of list) {
    const a = Number(t.amount);
    if (t.type === 'in') get(t.account_id).in += a;
    else if (t.type === 'out') get(t.account_id).out += a;
    else if (t.type === 'transfer') { get(t.account_id).tout += a; get(t.to_account_id).tin += a; }
  }
  return s;
}

/** Spending per day of a month, one key per account id. */
export function dailySeries(list, month, accounts) {
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const row = { day: i + 1 };
    for (const a of accounts) row[a.id] = 0;
    return row;
  });
  for (const t of list) {
    if (t.type !== 'out' || monthOf(t.date) !== month) continue;
    const row = days[Number(t.date.slice(8)) - 1];
    row[t.account_id] = round2((row[t.account_id] || 0) + Number(t.amount));
  }
  return days;
}

export function groupByDate(list) {
  const groups = [];
  let cur = null;
  for (const t of list) {
    if (!cur || cur.date !== t.date) {
      cur = { date: t.date, items: [], in: 0, out: 0 };
      groups.push(cur);
    }
    cur.items.push(t);
    if (t.type === 'in') cur.in += Number(t.amount);
    if (t.type === 'out') cur.out += Number(t.amount);
  }
  return groups;
}

/** Possible duplicate: same amount and type within a day of the given date. */
export function findDuplicate(txs, { amount, type, date }) {
  if (!amount || !date) return null;
  return txs.find((t) => t.type === type && Math.abs(Number(t.amount) - amount) < 0.01 && Math.abs(daysBetween(t.date, date)) <= 1) || null;
}
