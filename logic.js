// Pure game logic: matching, scoring, daily prompt selection. No DOM.
const LAUNCH = Date.UTC(2026, 11, 6); // Daily Digs #1
const PER_DAY = 7;
const MAX_M = 1000; // deepest possible dig per prompt

function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayNumber(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - LAUNCH) / 864e5) + 1;
}

// mulberry32
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(n, seed) {
  const a = [...Array(n).keys()], r = rng(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Walk through the pool in shuffled cycles so prompts don't repeat until the pool runs out.
function dailyIndices(day, n, count = PER_DAY) {
  const out = [];
  for (let k = (day - 1) * count; out.length < count; k++) {
    const cycle = Math.floor(k / n);
    const i = shuffled(n, 9001 + cycle)[((k % n) + n) % n];
    if (!out.includes(i)) out.push(i);
  }
  return out;
}

function norm(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(a|an|the) /, '');
}

// Spellings a word might take: plural-insensitive, space-insensitive.
function variants(s) {
  const w = norm(s).replace(/ /g, '');
  const v = new Set([w]);
  if (w.endsWith('s') && w.length > 3) v.add(w.slice(0, -1));
  if (w.endsWith('es') && w.length > 4) v.add(w.slice(0, -2));
  if (w.endsWith('ies') && w.length > 4) v.add(w.slice(0, -3) + 'y');
  return v;
}

// Typo distance: insert/delete/swap-letter/transpose each cost 1. Stops early past `max`.
function typoDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      cur[j] = v; rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    pp = prev; prev = cur;
  }
  return prev[b.length];
}

// How many typos we forgive, by word length.
const typoTolerance = len => (len <= 3 ? 0 : len <= 6 ? 1 : len <= 10 ? 2 : 3);

// p: { q, a } from prompts.js; extra: generated answers from bank.js (appended, rarer).
function prepare(p, extra = '') {
  const seen = new Set();
  const answers = [];
  for (const entry of (extra ? `${p.a},${extra}` : p.a).split(',')) {
    const aliases = entry.split('/').map(s => s.trim()).filter(Boolean);
    const keys = new Set(aliases.flatMap(a => [...variants(a)]));
    if ([...keys].some(k => seen.has(k))) continue; // duplicate: first (more common) wins
    keys.forEach(k => seen.add(k));
    answers.push({ display: aliases[0], keys, bases: aliases.map(a => norm(a).replace(/ /g, '')) });
  }
  return { q: p.q, answers };
}

// Returns { rank, display, fixed } or null. `fixed` = matched through autocorrect.
function match(prepared, input) {
  const iv = [...variants(input)];
  if (!iv[0]) return null;
  const { answers } = prepared;
  for (let r = 0; r < answers.length; r++)
    for (const k of iv) if (answers[r].keys.has(k)) return { rank: r, display: answers[r].display, fixed: false };
  // autocorrect: closest answer within tolerance; ties go to the more common answer
  const tol = typoTolerance(iv[0].length);
  if (!tol) return null;
  let best = null, bestD = tol + 1;
  for (let r = 0; r < answers.length && bestD > 1; r++)
    for (const b of answers[r].bases) {
      if (typoTolerance(b.length) === 0) continue;
      for (const k of iv) {
        // 2+ typos only count if the first letter matches (people rarely fumble it)
        const max = k[0] === b[0] ? bestD - 1 : Math.min(1, bestD - 1);
        const d = typoDist(k, b, max);
        if (d <= max) { bestD = d; best = { rank: r, display: answers[r].display, fixed: true }; }
      }
    }
  return best;
}

// Estimated odds that a random person gives this answer: Zipf curve over the ranked list.
function odds(rank, n) {
  let H = 0;
  for (let k = 1; k <= n; k++) H += 1 / k;
  return Math.round((rank + 1) * H);
}

// Depth from odds on a log scale: about 1 in 3 -> 10 m ... 1 in 8,000+ -> 1,000 m.
const LO = Math.log10(3), HI = Math.log10(8000);
function meters(rank, n) {
  const f = (Math.log10(odds(rank, n)) - LO) / (HI - LO);
  return Math.round(Math.min(MAX_M, Math.max(10, MAX_M * f)));
}

// Rarity label. Bands line up with odds of ~1 in 10 / 100 / 1,000 / 5,000.
function tier(m) {
  if (!m) return { level: 0, label: 'Not a scratch' };
  if (m < 153) return { level: 1, label: 'One in a handful' };
  if (m < 446) return { level: 2, label: 'One in a hundred' };
  if (m < 739) return { level: 3, label: 'One in a thousand' };
  if (m < 940) return { level: 4, label: 'One in a million' };
  return { level: 5, label: 'One in a groundhog' };
}

if (typeof module !== 'undefined')
  module.exports = { dateKey, dayNumber, dailyIndices, shuffled, norm, variants, prepare, match, odds, meters, tier, PER_DAY, MAX_M };
