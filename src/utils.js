// ---------- People ----------
export const PEOPLE = {
  parthiv: { key: 'parthiv', name: 'Parthiv', color: '#3b82f6' },
  ajith: { key: 'ajith', name: 'Ajith', color: '#f59e0b' },
};
export const otherPerson = (p) => (p === 'parthiv' ? 'ajith' : 'parthiv');

// ---------- Categories ----------
export const CATEGORIES = [
  'Food', 'Travel', 'Bills', 'Rent', 'Family', 'Loan / EMI',
  'Shopping', 'Health', 'Friends', 'Income', 'Transfer', 'Other',
];
export const CATEGORY_COLORS = {
  Food: '#7ab51d', Travel: '#3b82f6', Bills: '#8b5cf6', Rent: '#ef4444',
  Family: '#f59e0b', 'Loan / EMI': '#0ea5e9', Shopping: '#ec4899', Health: '#14b8a6',
  Friends: '#a16207', Income: '#22c55e', Transfer: '#64748b', Other: '#cbd5e1',
};

const KEYWORDS = [
  ['Food', ['tea', 'chaya', 'coffee', 'food', 'lunch', 'dinner', 'breakfast', 'snack', 'hotel', 'swiggy', 'zomato', 'palacharakk', 'grocery', 'kinnathappam', 'juice', 'milk']],
  ['Travel', ['bus', 'petrol', 'auto', 'train', 'metro', 'uber', 'ola', 'fuel', 'taxi']],
  ['Bills', ['recharge', 'current bill', 'electricity', 'wifi', 'internet', 'bill', 'insurance', 'pollution']],
  ['Rent', ['rent']],
  ['Loan / EMI', ['kuri', 'hdfc', 'loan', 'emi', 'post bank', 'postbank']],
  ['Family', ['amma', 'leena', 'ajila', 'family']],
  ['Shopping', ['flipkart', 'amazon', 'shopping', 'dress', 'hip hopz']],
  ['Health', ['medicine', 'doctor', 'hospital', 'pharmacy', 'ems', 'clinic']],
];

export function guessCategory(note, type = 'out') {
  if (type === 'in') return 'Income';
  if (type === 'transfer') return 'Transfer';
  const n = (note || '').toLowerCase();
  if (!n) return 'Other';
  for (const [cat, words] of KEYWORDS) if (words.some((w) => n.includes(w))) return cat;
  return 'Other';
}

const DEFAULT_CHIPS = ['Tea', 'Bus', 'Petrol', 'Food', 'Rent', 'Recharge', 'Kuri', 'HDFC', 'Leena', 'Medicine'];

// Quick-note buttons: your most used notes first, then defaults.
export function buildChips(txs, max = 10) {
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

// ---------- Dates (always local, as YYYY-MM-DD strings) ----------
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

// ---------- Calculations ----------
export const sortAsc = (a, b) => a.date.localeCompare(b.date) || (a.created_at || '').localeCompare(b.created_at || '');
export const sortDesc = (a, b) => sortAsc(b, a);
export const isMissingNote = (t) => !t.note || !t.note.trim();

/**
 * Shares of the one bank account.
 * debt > 0  -> Parthiv owes Ajith that much; debt < 0 -> Ajith owes Parthiv.
 * Debt = net transfers (loans) + any share that went below zero (spent the other's money).
 */
export function balances(txs, { before } = {}) {
  const b = { parthiv: 0, ajith: 0 };
  let loan = 0;
  for (const t of txs) {
    if (before && t.date >= before) continue;
    const a = Number(t.amount);
    if (t.type === 'in') b[t.person] += a;
    else if (t.type === 'out') b[t.person] -= a;
    else if (t.type === 'transfer') {
      b[t.person] -= a;
      b[otherPerson(t.person)] += a;
      loan += t.person === 'ajith' ? a : -a;
    }
  }
  const debt = loan + Math.max(0, -b.parthiv) - Math.max(0, -b.ajith);
  return { parthiv: round2(b.parthiv), ajith: round2(b.ajith), total: round2(b.parthiv + b.ajith), debt: round2(debt) };
}

export function debtText(debt) {
  if (Math.abs(debt) < 0.01) return 'All settled';
  return debt > 0 ? `Parthiv owes Ajith ${money(debt)}` : `Ajith owes Parthiv ${money(-debt)}`;
}

export function summarize(list) {
  const blank = () => ({ in: 0, out: 0, tin: 0, tout: 0 });
  const s = { parthiv: blank(), ajith: blank() };
  for (const t of list) {
    const a = Number(t.amount);
    if (t.type === 'in') s[t.person].in += a;
    else if (t.type === 'out') s[t.person].out += a;
    else if (t.type === 'transfer') {
      s[t.person].tout += a;
      s[otherPerson(t.person)].tin += a;
    }
  }
  return s;
}

export function dailySeries(list, month) {
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => ({ day: i + 1, parthiv: 0, ajith: 0 }));
  for (const t of list) {
    if (t.type !== 'out' || monthOf(t.date) !== month) continue;
    days[Number(t.date.slice(8)) - 1][t.person] += Number(t.amount);
  }
  return days.map((d) => ({ ...d, parthiv: round2(d.parthiv), ajith: round2(d.ajith) }));
}

export function categorySplit(list) {
  const m = new Map();
  for (const t of list) {
    if (t.type !== 'out') continue;
    const c = t.category || 'Other';
    m.set(c, (m.get(c) || 0) + Number(t.amount));
  }
  return [...m.entries()].map(([name, value]) => ({ name, value: round2(value) })).sort((a, b) => b.value - a.value);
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
