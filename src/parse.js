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
  // on payment screens the big amount can sit between "Paid to" and the name
  const skipAmount = '(?:₹?\\s*[0-9][0-9,.]*\\s*\\n\\s*)?';
  const stop = '(?=\\s+on\\b|\\s+ref|\\s+upi|\\s+via|\\s+avl|\\s+bal|\\s*\\(|\\s*\\.\\s|[,;]|\\n|$)';
  const patterns = type === 'in'
    ? [`received from\\s+${skipAmount}(.+?)${stop}`, `(?:from|by)\\s+(?:vpa\\s+)?(.+?)${stop}`]
    : [`paid to\\s+${skipAmount}(.+?)${stop}`, `(?:to|at|towards)\\s+(?:vpa\\s+)?(.+?)${stop}`];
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

// Numbers that are never the payment amount: ids, references, phone numbers, times, years.
const NOT_AMOUNT_LINE = /\b(upi|utr|txn|transaction|ref|reference|order|id|a\/c|acct|account|mobile|phone|otp)\b.{0,12}\d{6,}|\d{9,}/i;
const isTime = (s) => /\b\d{1,2}[:.]\d{2}\s*(am|pm)?\b/i.test(s);
const isYear = (v) => Number.isInteger(v) && v >= 1990 && v <= 2100;
// a number that is not glued to letters (so XXXXXX1234 and T2412… are skipped)
const NUMBER_TOKEN = /(?<![A-Za-z0-9.,])([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)(?![A-Za-z0-9])/g;
// OCR often reads the rupee sign as one of these digits
const RUPEE_AS_DIGIT = /^[237]/;

/**
 * All plausible money amounts, best guess first.
 * `lines` (from a screenshot) adds two signals:
 *  - size: payment apps show the amount in the largest font;
 *  - agreement: the amount usually appears more than once, and every reading of it "votes".
 */
export function findAmounts(text, lines = []) {
  const found = new Map(); // amount -> score
  const add = (value, score) => {
    if (!(value > 0) || value > 10000000) return;
    found.set(value, (found.get(value) || 0) + score);
  };
  const best = new Map(); // keep only the best text score per value
  const addText = (value, score) => {
    if (!(value > 0) || value > 10000000) return;
    best.set(value, Math.max(best.get(value) || 0, score));
  };
  let m;
  CURRENCY_AMOUNT.lastIndex = 0;
  while ((m = CURRENCY_AMOUNT.exec(text))) addText(toNumber(m[1]), nearBalance(text, m.index) ? 1 : 10 - Math.min(5, best.size));
  VERB_AMOUNT.lastIndex = 0;
  while ((m = VERB_AMOUNT.exec(text))) addText(toNumber(m[1]), 9);
  // A number standing alone on its line (the rupee sign is often misread or dropped by OCR).
  for (const line of text.split(/\n/)) {
    const l = line.trim();
    const mm = l.match(/^[₹%&Xx=]?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]{1,7}(?:\.[0-9]{1,2})?)$/);
    if (mm && !isTime(l) && !isYear(toNumber(mm[1]))) addText(toNumber(mm[1]), 6);
  }
  for (const [v, sc] of best) add(v, sc);

  if (lines.length) {
    const heights = lines.map((x) => x.height).sort((a, b) => a - b);
    const median = heights[Math.floor(heights.length / 2)] || 1;
    const votes = new Map();
    const vote = (v, w) => votes.set(v, (votes.get(v) || 0) + w);
    for (const line of lines) {
      const t = line.text.trim();
      if (!t || NOT_AMOUNT_LINE.test(t) || isTime(t)) continue;
      const ratio = line.height / median;
      const sizeBonus = ratio >= 1.5 ? 8 + Math.min(8, (ratio - 1.5) * 6) : 0;
      NUMBER_TOKEN.lastIndex = 0;
      while ((m = NUMBER_TOKEN.exec(t))) {
        const raw = m[1];
        const v = toNumber(raw);
        if (isYear(v) || raw.replace(/\D/g, '').length > 8) continue;
        const hasRupee = /₹\s*$/.test(t.slice(0, m.index));
        vote(v, 1);
        if (sizeBonus) add(v, 6 + sizeBonus);
        // "₹1,250" read as "21,250": the number without its first digit gets a vote too
        if (!hasRupee && RUPEE_AS_DIGIT.test(raw) && raw.replace(/\D/g, '').length >= 3) {
          const shorter = toNumber(raw.replace(/,/g, '').slice(1));
          vote(shorter, 1);
          if (sizeBonus) add(shorter, 6 + sizeBonus - 2);
        }
      }
    }
    for (const [v, n] of votes) if (n >= 2) add(v, (n - 1) * 5);
  }
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** Fix the usual OCR mistakes: a misread rupee sign before a number, and O→0, l/I/|→1, S→5 inside amounts. */
export function cleanOcrText(text) {
  return String(text || '')
    .replace(/(^|[\s(])[%&Xx=<{F][ \t]?(?=[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?(?![0-9A-Za-z])|[0-9]{1,7}(?:\.[0-9]{1,2})?(?![0-9A-Za-z,]))/gm, '$1₹')
    .replace(/(₹|\brs\.?|\binr)(\s*)([0-9OoIl|S][0-9OoIl|S,.]*)/gi, (_, cur, sp, num) => cur + sp + num.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5'));
}

/**
 * Parse a bank SMS or OCR text.
 * Returns { amount, amounts, type, date, party, isPayment }
 */
export function parseMoneyText(raw, { lines = [] } = {}) {
  const text = String(raw || '').replace(/\r/g, '');
  const flat = text.replace(/\s+/g, ' ');
  const amounts = findAmounts(text, lines);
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

/** Lines of a Tesseract result with their height; `scale` converts a resized image back to original size. */
export function ocrLines(data, scale = 1) {
  const lines = data.lines?.length ? data.lines : (data.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => p.lines || []));
  return lines
    .filter((l) => /[0-9A-Za-z]/.test(l.text))
    .map((l) => ({ text: cleanOcrText(l.text.trim()), height: (l.bbox.y1 - l.bbox.y0) * scale, top: l.bbox.y0 * scale }));
}

/** Greyscale copy of the image (and a half-size copy for big screenshots, where large text reads better). */
async function prepareImages(file) {
  const bmp = await createImageBitmap(file);
  const draw = (scale) => {
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  };
  const base = bmp.width < 500 ? 2 : 1; // tiny images: enlarge a little
  return [
    { image: draw(base), scale: 1 / base },
    ...(bmp.width >= 900 ? [{ image: draw(0.5), scale: 2 }] : []),
  ];
}

/** Read the text in a screenshot (runs in the browser; the image is never uploaded). Returns { text, lines }. */
let workerPromise = null;
let progressCallback = null;
export async function readImageText(file, onProgress) {
  progressCallback = onProgress || null;
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(async ({ createWorker }) => {
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && progressCallback) progressCallback(m.progress);
        },
      });
      // 11 = "sparse text": finds text anywhere, including the big amount payment apps show
      await worker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '300' });
      return worker;
    });
  }
  const worker = await workerPromise;
  let passes;
  try {
    passes = await prepareImages(file);
  } catch {
    passes = [{ image: file, scale: 1 }]; // very old browser: read the original image
  }
  const lines = [];
  for (let i = 0; i < passes.length; i += 1) {
    const share = 100 / passes.length;
    progressCallback = onProgress ? (p) => onProgress(Math.round(i * share + p * share)) : null;
    const { data } = await worker.recognize(passes[i].image, {}, { text: true, blocks: true });
    lines.push(...ocrLines(data, passes[i].scale).map((l) => ({ ...l, pass: i })));
  }
  return { text: screenText(lines), lines };
}

/** Text for reading words (date, payee, in/out): the full-size pass, top to bottom. */
export function screenText(lines) {
  return lines.filter((l) => !l.pass).sort((a, b) => a.top - b.top).map((l) => l.text).join('\n');
}
