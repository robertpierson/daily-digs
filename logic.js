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

// The AI may only fix spelling, not swap in a different answer ("plutonium" -> "cheese" is refused).
function closeEnough(typed, fixed) {
  const a = norm(typed).replace(/ /g, ''), b = norm(fixed).replace(/ /g, '');
  // plurals ("s"/"es") only: "candy medicine" is not a typo of "candy"
  if (a === b || (Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a)))) return true;
  const tol = typoTolerance(Math.max(a.length, b.length));
  return typoDist(a, b, tol) <= tol;
}

// Word-play prompts get checked by spelling, not by the AI ("dog" does not rhyme with DIG).
function wordRule(q, answer) {
  const w = norm(answer).replace(/ /g, '');
  let m;
  if ((m = q.match(/rhymes with (\w+)/i))) {
    const base = m[1].toLowerCase(), end = base.match(/[aeiouy]+[^aeiouy]*$/)[0];
    return w !== base && w.endsWith(end);
  }
  if ((m = q.match(/starts with (\w+)/i))) return w.startsWith(m[1].toLowerCase()) && w.length > m[1].length;
  if ((m = q.match(/ends with (\w+)/i))) return w.endsWith(m[1].toLowerCase()) && w.length > m[1].length;
  if (/double O/i.test(q)) return w.includes('oo');
  return true;
}

const FILLER = new Set(['name', 'something', 'that', 'thats', 'with', 'from', 'type', 'kind', 'famous', 'people', 'find', 'take', 'you', 'the', 'and', 'for', 'can', 'are', 'has', 'its', 'word']);
// Family friendly: adult answers are refused whatever the prompt. Kept narrow so birds (blue tit, booby) still count.
const ADULT = /\b(porn\w*|xxx|hentai|nsfw|onlyfans|erotic\w*|stripper|strip ?club|dildo|orgasm\w*|penis|vagina|blowjob|bdsm|masturbat\w*|prostitut\w*|hooker|sex|sexy|sexual|nude|nudes|nudity|fetish\w*|boobs|genital\w*)\b/i;
const isAdult = answer => ADULT.test(answer);

// The prompt's main noun: "Name a video game" -> "game", "Name an animal that lives underground" -> "animal".
// null when the prompt has none ("Name something you find in a kitchen").
const CUT = new Set(['that', 'which', 'who', 'with', 'you', 'in', 'from', 'of', 'on', 'at', 'for', 'to', 'people', 'by']);
function headNoun(q) {
  const w = norm(q).split(' ').slice(1); // drop "name"
  const stop = w.findIndex(x => CUT.has(x));
  const head = (stop < 0 ? w : w.slice(0, stop)).filter(x => x.length > 2 && !FILLER.has(x));
  return head.length ? head[head.length - 1] : null;
}
// Depth range per AI rarity bucket. Each answer lands at a fixed spot inside its range.
const DEPTHS = {
  'very common': [12, 60], common: [70, 150], uncommon: [160, 440],
  rare: [450, 735], 'very rare': [745, 935], 'ultra rare': [945, 1000],
};
function meters(rarity, answer) {
  const [lo, hi] = DEPTHS[rarity] || DEPTHS.common;
  let h = 2166136261; // FNV-1a hash of the answer: same answer, same depth, for everyone
  for (const c of norm(answer)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.round(lo + ((h >>> 0) / 4294967296) * (hi - lo));
}

// Rarity label.
function tier(m) {
  if (!m) return { level: 0, label: 'Not a scratch' };
  if (m < 153) return { level: 1, label: 'Common as dirt' };
  if (m < 446) return { level: 2, label: 'Groundhog approved' };
  if (m < 739) return { level: 3, label: 'Deep dig' };
  if (m < 940) return { level: 4, label: 'Burrow legend' };
  return { level: 5, label: 'One in a groundhogillion' };
}

if (typeof module !== 'undefined')
  module.exports = { isAdult, headNoun, dateKey, dayNumber, dailyIndices, shuffled, norm, closeEnough, wordRule, meters, tier, DEPTHS, PER_DAY, MAX_M };
