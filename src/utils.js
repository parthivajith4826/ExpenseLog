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
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
/** ₹1,500 for whole rupees, ₹66,653.30 when there are paise. */
export function money(n, { sign = false } = {}) {
  const v = round2(n);
  const prefix = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  const a = Math.abs(v);
  return `${prefix}₹${(Number.isInteger(a) ? nf0 : nf2).format(a)}`;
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

// ---------- Categories ----------
export const sortCategories = (a, b) => (a.sort_order - b.sort_order) || a.created_at.localeCompare(b.created_at);

// Words that point to a category, matched against the note. Keyed by the category's name (any case).
const CATEGORY_WORDS = {
  food: /\b(tea|chaya|coffee|food|lunch|dinner|breakfast|snacks?|hotel|restaurant|biriyani|biryani|juice|swiggy|zomato|meals?|bakery|parotta|porotta|shawarma|pizza|burger|cake|ice ?cream)\b/i,
  groceries: /\b(grocer(y|ies)|vegetables?|veg|fish|meat|chicken|beef|milk|supermarket|rice|eggs?|fruits?|provisions?|bigbasket|blinkit|zepto)\b/i,
  travel: /\b(bus|train|auto|taxi|cab|uber|ola|rapido|petrol|diesel|fuel|metro|tickets?|toll|parking|flight|fastag)\b/i,
  bills: /\b(recharge|electricity|current bill|kseb|wifi|wi-fi|internet|broadband|rent|emi|gas|cylinder|water bill|jio|airtel|bsnl|dth|insurance|bill|subscription|netflix|hotstar|prime)\b/i,
  shopping: /\b(amazon|flipkart|myntra|meesho|ajio|dress|shirt|pants|shoes|clothes|shopping|watch|bag)\b/i,
  health: /\b(medicines?|medical|hospital|doctor|pharmacy|clinic|tablets?|lab|scan|dental|gym)\b/i,
  family: /\b(family|home|house|amma|achan|mom|dad|mother|father|wife|brother|sister|kids?)\b/i,
};

/** For each note (lower-case) the category it was given most often. */
export function learnCategories(txs) {
  const counts = new Map(); // note -> Map(categoryId -> n)
  for (const t of txs) {
    const n = (t.note || '').trim().toLowerCase();
    if (!n || !t.category_id) continue;
    if (!counts.has(n)) counts.set(n, new Map());
    const m = counts.get(n);
    m.set(t.category_id, (m.get(t.category_id) || 0) + 1);
  }
  const best = new Map();
  for (const [n, m] of counts) best.set(n, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  return best;
}

/** Best category for a note: what you used before for the same note, otherwise a keyword match. */
export function guessCategory(note, categories, learned) {
  const n = (note || '').trim().toLowerCase();
  if (!n) return null;
  const known = learned?.get(n);
  if (known && categories.some((c) => c.id === known)) return known;
  for (const c of categories) {
    const words = CATEGORY_WORDS[c.name.trim().toLowerCase()];
    if (words?.test(n)) return c.id;
  }
  return null;
}

// ---------- Periods ----------
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return toISO(new Date(y, m - 1, d + n));
}
export function shortDate(iso, withYear = true) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

/** Everything about one account (or 'all') in one month, for the shareable summary. */
export function monthReport(txs, month, accountId, categories) {
  const start = `${month}-01`;
  const next = `${shiftMonth(month, 1)}-01`;
  const all = accountId === 'all';
  const inMonth = txs.filter((t) => t.date >= start && t.date < next && (all || touches(t, accountId))).sort(sortAsc);
  const pick = (b) => (all ? b.total : b.by[accountId] || 0);
  const r = {
    opening: pick(balances(txs, { before: start })),
    closing: pick(balances(txs, { before: next })),
    received: 0, spent: 0, tin: 0, tout: 0,
    entries: inMonth,
  };
  const byCat = new Map();
  for (const t of inMonth) {
    const a = Number(t.amount);
    if (t.type === 'in') r.received += a;
    else if (t.type === 'out') {
      r.spent += a;
      byCat.set(t.category_id || null, (byCat.get(t.category_id || null) || 0) + a);
    } else if (!all) {
      if (t.account_id === accountId) r.tout += a;
      else r.tin += a;
    }
  }
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
  r.byCategory = [...byCat.entries()]
    .map(([id, amount]) => ({ id, name: catById[id]?.name || 'No category', color: catById[id]?.color || '#cbd5e1', amount: round2(amount) }))
    .sort((a, b) => b.amount - a.amount);
  r.biggest = inMonth.filter((t) => t.type === 'out').sort((a, b) => b.amount - a.amount).slice(0, 3);
  for (const k of ['received', 'spent', 'tin', 'tout']) r[k] = round2(r[k]);
  return r;
}
