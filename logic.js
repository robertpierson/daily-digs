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

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function prepare(p) {
  const seen = new Set();
  const answers = [];
  for (const entry of p.a.split(',')) {
    const aliases = entry.split('/').map(s => s.trim()).filter(Boolean);
    const keys = new Set(aliases.flatMap(a => [...variants(a)]));
    if ([...keys].some(k => seen.has(k))) continue; // duplicate: first (more common) wins
    keys.forEach(k => seen.add(k));
    answers.push({ display: aliases[0], keys, bases: aliases.map(a => norm(a).replace(/ /g, '')) });
  }
  return { q: p.q, answers };
}

// Returns { rank, display } or null.
function match(prepared, input) {
  const iv = variants(input);
  const base = norm(input).replace(/ /g, '');
  if (!base) return null;
  const { answers } = prepared;
  for (let r = 0; r < answers.length; r++)
    for (const k of iv) if (answers[r].keys.has(k)) return { rank: r, display: answers[r].display };
  // typo forgiveness
  const tol = base.length >= 9 ? 2 : base.length >= 5 ? 1 : 0;
  if (!tol) return null;
  let best = null, bestD = tol + 1;
  answers.forEach((a, r) => a.bases.forEach(b => {
    const d = lev(base, b);
    if (d < bestD) { bestD = d; best = { rank: r, display: a.display }; }
  }));
  return best;
}

function meters(rank, n) {
  const frac = n > 1 ? rank / (n - 1) : 1;
  return Math.round(50 + (MAX_M - 50) * Math.pow(frac, 0.85));
}

// How rare a dig was. Top tier: one in a groundhog.
function tier(m) {
  if (!m) return { level: 0, label: 'Not a scratch' };
  if (m < 250) return { level: 1, label: 'One in a handful' };
  if (m < 500) return { level: 2, label: 'One in a hundred' };
  if (m < 750) return { level: 3, label: 'One in a thousand' };
  if (m < 900) return { level: 4, label: 'One in a million' };
  return { level: 5, label: 'One in a groundhog' };
}

if (typeof module !== 'undefined')
  module.exports = { dateKey, dayNumber, dailyIndices, shuffled, norm, variants, prepare, match, meters, tier, PER_DAY, MAX_M };
