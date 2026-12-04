// Reads Indian bank / UPI messages and payment-app screenshots (after OCR)
// and pulls out: amount, money in or out, date and who it was paid to / received from.

import { pad, todayISO } from './utils.js';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

const OUT_WORDS = /\b(debited|spent|paid|sent|withdrawn|withdrawal|purchase|deducted|dr\b|transferred to|payment of|paid to)/i;
const IN_WORDS = /\b(credited|received|deposited|refund(ed)?|cr\b|received from|added to)/i;
const NOT_A_PAYMENT = /\b(otp|one[- ]time password|verification code|will be debited|due on|due date|bill generated|minimum amount due|request(ed)? (money|payment)|has requested|e-?mandate|autopay (set|registered)|statement)\b/i;

const NUM = '([0-9]{1,3}(?:,[0-9]{2,3})*(?:\\.[0-9]{1,2})?|[0-9]+(?:\\.[0-9]{1,2})?)';
const CURRENCY_AMOUNT = new RegExp(`(?:₹|\\brs\\.?|\\binr)\\s*:?\\s*${NUM}`, 'gi');
const VERB_AMOUNT = new RegExp(`\\b(?:debited|credited|paid|sent|received|spent|withdrawn)\\s+(?:with|by|for|of)?\\s*(?:₹|rs\\.?|inr)?\\s*${NUM}`, 'gi');

const toNumber = (s) => Number(String(s).replace(/,/g, ''));
const nearBalance = (text, index) => /(bal|balance|lmt|limit|avl|available)[^0-9]{0,12}$/i.test(text.slice(Math.max(0, index - 22), index));

function isoFrom(y, m, d) {
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return null;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return iso <= todayISO() ? iso : null; // a payment can't be in the future
}

export function findDate(text) {
  const t = text.replace(/\s+/g, ' ');
  let m;
  // 2026-12-03
  if ((m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/))) {
    const r = isoFrom(+m[1], +m[2], +m[3]);
    if (r) return r;
  }
  // 03-12-26, 03/12/2026, 3.12.26  (Indian order: day first)
  if ((m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) {
    const r = isoFrom(+m[3], +m[2], +m[1]);
    if (r) return r;
  }
  // 03-Dec-26, 03Dec26, 3 Dec 2026, 03 DEC, 2026
  if ((m = t.match(/\b(\d{1,2})[\s-]?([a-z]{3,4})[a-z]*[\s,-]*(\d{2,4})\b/i)) && MONTHS[m[2].toLowerCase()]) {
    const r = isoFrom(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    if (r) return r;
  }
  // Dec 3, 2026
  if ((m = t.match(/\b([a-z]{3,4})[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/i)) && MONTHS[m[1].toLowerCase()]) {
    const r = isoFrom(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    if (r) return r;
  }
  return null;
}

function findType(text) {
  const o = text.search(OUT_WORDS);
  const i = text.search(IN_WORDS);
  if (o === -1 && i === -1) return null;
  if (o === -1) return 'in';
  if (i === -1) return 'out';
  return o < i ? 'out' : 'in';
}

const OWN_ACCOUNT = /^(a\/?c|acct|account|your|ac\b|card|xx|\*|\d|rs\b|rs\.|inr|₹)/i;
function cleanParty(s) {
  if (!s) return null;
  let p = s.replace(/\s+/g, ' ').trim().replace(/[.,:;-]+$/, '');
  if (!p || p.length < 2 || OWN_ACCOUNT.test(p)) return null;
  if (/@/.test(p)) p = p.split(/\s/)[0]; // UPI id
  return p.length > 40 ? p.slice(0, 40) : p;
}

function findParty(text, type) {
  const stop = '(?=\\s+on\\b|\\s+ref|\\s+upi|\\s+via|\\s+avl|\\s+bal|\\s*\\(|\\s*\\.\\s|[,;]|\\n|$)';
  const patterns = type === 'in'
    ? [`received from\\s+(.+?)${stop}`, `(?:from|by)\\s+(?:vpa\\s+)?(.+?)${stop}`]
    : [`paid to\\s+(.+?)${stop}`, `(?:to|at|towards)\\s+(?:vpa\\s+)?(.+?)${stop}`];
  // fall-backs for both: a UPI id, or the last word of "UPI/P2M/12345/SWIGGY"
  patterns.push('vpa\\s+([\\w.\\-]+@[a-z]+)', 'upi\\/(?:[a-z0-9]+\\/)*\\d+\\/([a-z][a-z0-9 .&]{1,30}?)(?=[\\/.,;]|\\s+avl|\\s+bal|$)');
  for (const p of patterns) {
    const re = new RegExp(p, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const party = cleanParty(m[1]);
      if (party) return party;
    }
  }
  return null;
}

/** All plausible money amounts in the text, best guess first. */
export function findAmounts(text) {
  const found = new Map(); // amount -> score
  const add = (value, score) => {
    if (!(value > 0) || value > 10000000) return;
    found.set(value, Math.max(found.get(value) || 0, score));
  };
  let m;
  CURRENCY_AMOUNT.lastIndex = 0;
  while ((m = CURRENCY_AMOUNT.exec(text))) add(toNumber(m[1]), nearBalance(text, m.index) ? 1 : 10 - Math.min(5, found.size));
  VERB_AMOUNT.lastIndex = 0;
  while ((m = VERB_AMOUNT.exec(text))) add(toNumber(m[1]), 9);
  // Screenshots: the rupee sign is often read as % & X F or 2 by OCR. Accept numbers on their own line.
  for (const line of text.split(/\n/)) {
    const l = line.trim();
    const mm = l.match(/^[%&XxFz₹=]?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]{1,7}(?:\.[0-9]{1,2})?)$/);
    if (mm && !/^\d{1,2}[:.]\d{2}$/.test(l) && !/^(19|20)\d{2}$/.test(mm[1])) add(toNumber(mm[1]), 6);
  }
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/**
 * Parse a bank SMS or OCR text.
 * Returns { amount, amounts, type, date, party, isPayment }
 */
export function parseMoneyText(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  const flat = text.replace(/\s+/g, ' ');
  const amounts = findAmounts(text);
  const type = findType(flat) || 'out';
  const isPayment = amounts.length > 0 && !NOT_A_PAYMENT.test(flat) && (OUT_WORDS.test(flat) || IN_WORDS.test(flat) || /success|completed|paid|received/i.test(flat));
  return {
    amount: amounts[0] || null,
    amounts: amounts.slice(0, 5),
    type,
    date: findDate(text) || todayISO(),
    party: findParty(text, type),
    isPayment,
  };
}

/** Read the text in a screenshot (runs in the browser; the image is never uploaded). */
let workerPromise = null;
let progressCallback = null;
export async function readImageText(file, onProgress) {
  progressCallback = onProgress || null;
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && progressCallback) progressCallback(Math.round(m.progress * 100));
      },
    }));
  }
  const worker = await workerPromise;
  const { data } = await worker.recognize(file);
  return data.text || '';
}
