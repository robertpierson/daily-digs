// Daily Digs pixel-art scene: snowy surface, strata, tunnel, groundhog.
// Everything is drawn at low resolution (1 art pixel = S screen pixels) and scaled up crisp.

// Calm mode: no flashing, shaking or big effects. On if the device asks for reduced motion, or the player turns it on.
let SCENE_REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches || (() => { try { return localStorage.getItem('daily-digs:calm') === '1'; } catch { return false; } })();

// ---------- palette + sprites ----------
const PAL = {
  k: '#24150c', b: '#8d5a32', d: '#6a4123', l: '#d8b08a', e: '#0e0805', n: '#3b2214', w: '#fff8ec',
  c: '#efe3cf', B: '#ad7444', o: '#e8762b', g: '#6cbf45', G: '#3d7a2a', y: '#f2c14e', Y: '#b8862b', r: '#b8432d',
  s: '#a3a7ab', S: '#6b7178', p: '#c0703f', P: '#7d4428', u: '#8ce3f5', U: '#3b8fb8', v: '#c99af5',
  V: '#7d4fc0', m: '#ff8a2a', M: '#ffe08a', h: '#7a5232', H: '#4a3020', x: '#f07a8a', z: '#ffffff',
  // plush groundhog: soft outline, warm fur, cream tummy, pink blush
  K: '#3e2616', f: '#bb8654', F: '#986840', q: '#ddb183', Q: '#f8e8d0', R: '#f4a3a8',
};

const SPR = {
  // sitting up on the snow, hugging its tummy
  sit: [
    '.......KKKKKKKK.......',
    '..KKK.KffffffffK.KKK..',
    '.KRRKffqqffffffffKRRK.',
    '.KKKffqqffffffffffKKK.',
    '.KfqqfffffffffffffffK.',
    '.KffffzeffffffzeffffK.',
    '.KffffeeffffffeeffffK.',
    '.KffffeefQQQQfeeffffK.',
    '.KfRRffQQQnnQQQffRRfK.',
    '.KfRRffQKQKKQKQffRRfK.',
    '.KfffffQQQzzQQQfffffK.',
    '.KffffffQQFFQQffffffK.',
    'KffffQQQQQQQQQQQQffffK',
    'KfffKKQQQQQQQQQQKKfffK',
    'KffKqqKQQQQQQQQKqqKffK',
    'KffKqqKQQQQQQQQKqqKffK',
    'KfffKKQQQQQQQQQQKKfffK',
    'KFfffQQQQQQQQQQQQfffFK',
    '.KFFffQQQQQQQQQQffFFK.',
    '..KFFFffffffffffFFFK..',
    '..KqqqKKKKKKKKKKqqqK..',
    '..KKKKK........KKKKK..',
  ],
  heart: ['.RR.RR.', 'RzRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'],
  // tap emotes (one per costume)
  star: ['...y...', '..yyy..', 'yyyyyyy', '.yyyyy.', '.yy.yy.', '.y...y.'],
  fish: ['.uuu..u', 'uuuuuuu', 'uzuuuuu', '.uuu..u'],
  cheese: ['....yyy', '..yyyyy', 'yyyYyyy', 'yyyyyyy', 'yYyyyYy'],
  carrot: ['..g.g..', '...g...', '..ooo..', '..ooo..', '...o...'],
  snowflake: ['...u...', '.u.u.u.', '..uuu..', 'uuuzuuu', '..uuu..', '.u.u.u.', '...u...'],
  flame: ['...m...', '..mm...', '..mMm..', '.mMMm..', '.mMMMm.', '..mmm..'],
  bone: ['zz...zz', '.zzzzz.', 'zz...zz'],
  leaf: ['....gg.', '..ggGg.', '.gGgg..', 'gGgg...', '.g.....'],
  coin: ['..yyy..', '.yYyYy.', '.yYyYy.', '.yYyYy.', '..yyy..'],
  sparkle: ['...v...', '..vzv..', 'vvzzzvv', '..vzv..', '...v...'],
  fly: ['z.k.z', '.zkz.', '..k..'],
  crown: ['y.y.y', 'yyyyy', 'yryry', 'yyyyy'],
  acorn: ['..P..', '.PPP.', 'ppppp', '.ppp.', '..p..'],
};

function bakeSprite(rows, recolor, pal = PAL) {
  const w = rows[0].length, h = rows.length;
  rows.forEach((r, i) => { if (r.length !== w) console.error('sprite row width', i, r); });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    x.fillStyle = recolor || pal[ch]; x.fillRect(i, y, 1, 1);
  }));
  return c;
}
const IMG = Object.fromEntries(Object.entries(SPR).map(([k, v]) => [k, bakeSprite(v)]));
// blink: happy closed eyes (^ ^): eye rows go to fur, the lowest eye row becomes a dark line
// side: 0 both eyes, 1 only the eye on the viewer's right (a wink)
const onSide = (x, w, side) => !side || x >= w / 2;
const blinkRows = (rows, side) => {
  const eyes = rows.map((r, i) => (/[ez]/.test(r) ? i : -1)).filter(i => i >= 0), last = eyes[eyes.length - 1];
  return rows.map((r, i) => !eyes.includes(i) ? r : [...r].map((ch, x) => (!/[ez]/.test(ch) || !onSide(x, r.length, side) ? ch : i === last ? 'K' : 'f')).join(''));
};
IMG.sitBlink = bakeSprite(blinkRows(SPR.sit));
IMG.sitWink = bakeSprite(blinkRows(SPR.sit, 1));
IMG.shadow = bakeSprite(SPR.sit, 'rgba(40,52,90,0.28)');

// ---------- digging frames + costumes ----------
// Underground the groundhog faces us too, paddling its paws up and down.
const stampRows = (rows, art, x, y) => rows.map((r, i) => {
  const a = art[i - y];
  return a ? [...r].map((ch, j) => (j >= x && j < x + a.length && a[j - x] !== '.' ? a[j - x] : ch)).join('') : r;
});
const NO_PAWS = SPR.sit.map((r, i) => (i >= 13 && i <= 16 ? SPR.sit[12] : r));
const PAW = ['.KK.', 'KqqK', 'KqqK', '.KK.'];
IMG.digA = bakeSprite(stampRows(stampRows(NO_PAWS, PAW, 0, 10), PAW, 18, 10)); // paws up
IMG.digB = bakeSprite(stampRows(stampRows(NO_PAWS, PAW, 2, 16), PAW, 16, 16)); // paws scooping low
IMG.sit.hb = IMG.sitBlink.hb = IMG.sitWink.hb =IMG.digA.hb = IMG.digB.hb = 14;

// Costume art lives in costumes.js (made by tools/costumes.py). The buck teeth always poke out.
function bakeArt(a, blink, side) {
  let rows = a.rows;
  if (blink) { // close the eyes: everything but the bottom row of each eye becomes face
    const eye = Object.keys(a.pal).find(k => a.pal[k] === a.eyeColor);
    rows = rows.map((r, y) => [...r].map((ch, x) => {
      const below = (rows[y + 1] || '')[x];
      if ((ch === eye || a.pal[ch] === '#ffffff') && below === eye && onSide(x, r.length, side)) {
        const n = [r[x - 1], r[x + 1], r[x - 2], r[x + 2]].find(c => c && c !== eye && a.pal[c] !== '#ffffff');
        return n || ch;
      }
      return ch;
    }).join(''));
  }
  const c = bakeSprite(rows, null, a.pal);
  c.hb = a.hb;
  return c;
}
const skinCache = {};
function skinImgs(skin) {
  const a = typeof COSTUME_ART !== 'undefined' && COSTUME_ART[skin];
  if (!a) return IMG;
  const e = { ...a.sit, eyeColor: a.eye };
  return skinCache[skin] ||= { sit: bakeArt(a.sit), sitBlink: bakeArt(e, true), sitWink: bakeArt(e, true, 1), digA: bakeArt(a.digA), digB: bakeArt(a.digB), costume: true };
}

// tap animations: every costume moves its own way and pops its own emote
const POKES = {
  groundhog: ['squish', 'heart'], mouse: ['hop', 'cheese'], cat: ['wiggle', 'fish'], bunny: ['bounce', 'carrot'],
  raccoon: ['roll', 'star'], beaver: ['jelly', 'acorn'], hamster: ['spin', 'cheese'], penguin: ['wiggle', 'snowflake'],
  husky: ['shake', 'bone'], snowyhusky: ['hop', 'snowflake'], polar: ['jelly', 'fish'], arcticfox: ['spin', 'snowflake'],
  leopard: ['grow', 'star'], fox: ['flip', 'leaf'], redpanda: ['roll', 'leaf'], dragon: ['shake', 'flame'],
  unicorn: ['flip', 'sparkle'], golden: ['spin', 'coin'], frog: ['bounce', 'fly'], koala: ['wiggle', 'leaf'], royal: ['grow', 'crown'],
  moonbunny: ['bounce', 'star'], yeti: ['jelly', 'snowflake'], galaxy: ['flip', 'sparkle'],
};
const S1 = p => Math.sin(p * Math.PI);
const ANIMS = { // p: 0 -> 1 over the poke
  squish: p => ({ sx: 1 + 0.1 * S1(p), sy: 1 - 0.1 * S1(p) }),
  hop: p => ({ dy: -12 * S1(p) }),
  bounce: p => ({ dy: -7 * Math.abs(Math.sin(p * 3 * Math.PI)) * (1 - p * 0.5) }),
  wiggle: p => ({ rot: 0.3 * Math.sin(p * 6 * Math.PI) * (1 - p) }),
  spin: p => ({ sx: Math.cos(p * 2 * Math.PI) }),
  roll: p => ({ rot: p * 2 * Math.PI, dy: -4 * S1(p) }),
  shake: p => ({ dx: 3 * Math.sin(p * 30) * (1 - p) }),
  grow: p => ({ sx: 1 + 0.2 * S1(p), sy: 1 + 0.2 * S1(p) }),
  jelly: p => ({ sx: 1 + 0.1 * Math.sin(p * 5 * Math.PI) * (1 - p), sy: 1 - 0.1 * Math.sin(p * 5 * Math.PI) * (1 - p) }),
  flip: p => ({ dy: -14 * S1(p), rot: p * 2 * Math.PI }),
};

// ---------- zones ----------
const LAYERS = [
  { name: 'Frozen Topsoil', to: 250, c: ['#5e4330', '#4b3424', '#735239'], deco: 'roots' },
  { name: 'Root Cellar', to: 800, c: ['#77492c', '#5f3a22', '#8d5a37'], deco: 'worms' },
  { name: 'Clay Beds', to: 1600, c: ['#9a5a36', '#7d4529', '#b16d45'], deco: 'pebbles' },
  { name: 'Fossil Shelf', to: 2500, c: ['#8f8068', '#756852', '#a89a80'], deco: 'shells' },
  { name: 'Lost Ruins', to: 3500, c: ['#6d6a73', '#56535c', '#85828b'], deco: 'bricks' },
  { name: 'Bedrock', to: 4500, c: ['#4a4350', '#38323d', '#5d5565'], deco: 'boulders' },
  { name: 'Crystal Caverns', to: 5600, c: ['#2c2546', '#211b36', '#3b3260'], deco: 'gems' },
  { name: 'Magma Mantle', to: 7000, c: ['#4b170e', '#36100a', '#6a2414'], deco: 'lava' },
  { name: 'The Core', to: Infinity, c: ['#c2410c', '#9a330a', '#ea6a1c'], deco: 'embers' },
];
const layerAt = m => LAYERS.find(l => m < l.to);
const layerStart = l => { const i = LAYERS.indexOf(l); return i ? LAYERS[i - 1].to : 0; };

// ---------- canvas ----------
const cv = document.getElementById('scene'), ctx = cv.getContext('2d');
let S = 3, AW = 0, AH = 0;
function resize() {
  S = Math.max(2, Math.round(Math.min(innerWidth, innerHeight * 1.2) / 240));
  AW = Math.ceil(innerWidth / S); AH = Math.ceil(innerHeight / S);
  cv.width = AW; cv.height = AH;
  cv.style.width = AW * S + 'px'; cv.style.height = AH * S + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize); resize();

const PX = 0.25;      // art px per meter
const SURFACE = 150;  // art y of the ground
const wy = m => SURFACE + Math.round(m * PX);
const START = 26; // a dig starts in a hole already this deep: the groundhog is in the dirt from the first second
const hy = m => wy(m) + START; // where a digging groundhog (and its tunnel) is at m meters
const pathX = m => {
  // wide screens: centered between the card and the right edge (world.lane, set by game.js)
  const cx = world.lane ? world.lane.c : AW / 2, amp = world.lane ? Math.min(world.lane.w * 0.05, 12) : Math.min(AW * 0.18, 40); // wide: stay near the middle
  return Math.round(cx + Math.sin(m / 190) * amp + Math.sin(m / 57 + 1) * amp * 0.25);
};
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// textured tile per layer: soft clumps + a few flecks (not per-pixel noise)
const TILES = LAYERS.map((l, i) => {
  const T = 48, c = document.createElement('canvas'); c.width = c.height = T;
  const x = c.getContext('2d'); x.fillStyle = l.c[0]; x.fillRect(0, 0, T, T);
  const r = (k) => hash(k, i * 131 + 7);
  for (let k = 0; k < 7; k++) { // darker clumps
    const cx = Math.floor(r(k) * T), cy = Math.floor(r(k + 50) * T), w = 4 + Math.floor(r(k + 90) * 6);
    x.fillStyle = l.c[1];
    for (const [dx, dy, ww] of [[1, 0, w - 2], [0, 1, w], [1, 2, w - 2]])
      for (let o = 0; o < ww; o++) x.fillRect((cx + dx + o) % T, (cy + dy) % T, 1, 1);
  }
  for (let k = 0; k < 4; k++) { // thin sediment streaks
    const sx = Math.floor(r(k + 400) * T), sy = Math.floor(r(k + 450) * T), len = 6 + Math.floor(r(k + 500) * 10);
    x.fillStyle = k % 2 ? l.c[2] : l.c[1];
    for (let o = 0; o < len; o++) x.fillRect((sx + o) % T, sy, 1, 1);
  }
  for (let k = 0; k < 6; k++) { // light pebbles with a shadow pixel
    const px = Math.floor(r(k + 200) * T), py = Math.floor(r(k + 260) * T);
    x.fillStyle = l.c[2]; x.fillRect(px, py, 2, 1);
    x.fillStyle = l.c[1]; x.fillRect(px, py + 1, 2, 1);
  }
  return ctx.createPattern(c, 'repeat');
});

const world = { view: 'lobby', crew: [], emotes: [], skin: 'groundhog', peek: 0, boop: 0, hog: null, shown: 0, target: 0, started: false, cam: 0, particles: [], t: 0, onLayer: null, lastLayer: null };
// confetti of rank-colored dirt around the groundhog (rare answers)
function burst(color, n) {
  if (SCENE_REDUCED || !world.hog) return;
  const h = world.hog, cx = h.x + h.w / 2, cy = h.y + h.h / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 90;
    world.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9 + Math.random() * 0.6, c: i % 3 ? color : '#ffffff' });
  }
}
function digTo(m) { world.target = m; if (SCENE_REDUCED) world.shown = m; }
// climb back up the tunnel to the snow, then call done
function climbUp(done) { world.climbUp = true; world.hole = world.shown; world.target = 0; world.onSurface = done; if (SCENE_REDUCED) world.shown = 0; }
function resetWorld(m = 0, started = false) {
  Object.assign(world, { shown: m, target: m, started, particles: [], lastLayer: m ? layerAt(m).name : null });
}

const flakes = Array.from({ length: 50 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2), s: 0.3 + hash(i, 3) * 0.7 }));
const rect = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

function drawSky(top) {
  const bands = ['#f7c9a0', '#efd9c0', '#c4dbe9', '#9cc2e0', '#7aa9d4', '#5d8fc4'];
  for (let y = Math.max(top, -400); y < SURFACE; y++) {
    const d = SURFACE - y, i = Math.min(bands.length - 1, Math.floor(d / 22));
    const dither = d % 22 === 0 && i > 0;
    rect(bands[i], 0, y, AW, 1);
    if (dither) for (let x = (y & 1); x < AW; x += 2) rect(bands[i - 1], x, y, 1, 1);
  }
  // pale winter sun
  const sx = Math.round(AW * 0.22), sy = SURFACE - 95;
  const disc = (R, col) => { for (let r = -R; r <= R; r++) { const w = Math.round(Math.sqrt(R * R - r * r)); rect(col, sx - w, sy + r, w * 2, 1); } };
  disc(15, 'rgba(255,241,201,0.18)'); disc(13, 'rgba(255,241,201,0.25)'); // soft glow
  disc(11, '#ffe3a1'); disc(10, '#fff1c9'); // rim all the way round, then the face
  // hills
  for (let x = 0; x < AW; x++) {
    const far = Math.round(SURFACE - 26 - Math.sin(x / 31) * 9 - Math.sin(x / 13) * 2);
    rect('#dfe9f2', x, far, 1, SURFACE - far);
    rect('#c7d6e4', x, far, 1, 1);
    const near = Math.round(SURFACE - 10 - Math.sin(x / 22 + 2) * 5);
    rect('#f2f7fb', x, near, 1, SURFACE - near);
  }
  // bare trees
  [[0.08, 1], [0.86, 0], [0.7, 1]].forEach(([fx, big]) => {
    const tx = Math.round(AW * fx), base = SURFACE - 3, h = big ? 30 : 22;
    rect('#5b4a44', tx, base - h, 2, h);
    for (let k = 0; k < 4; k++) {
      const y = base - h + 4 + k * 5, len = 4 + ((k * 7 + tx) % 5), dir = k % 2 ? 1 : -1;
      for (let j = 0; j < len; j++) rect('#5b4a44', tx + (dir > 0 ? 2 + j : -1 - j), y - Math.floor(j / 2), 1, 1);
      rect('#f4f8fb', tx + (dir > 0 ? 1 + len : -len), y - Math.floor(len / 2) - 1, 2, 1);
    }
  });
}

// layer seams: soft waves instead of random jaggies
const edge = (i, x) => (i ? Math.round(Math.sin(x / 11 + i * 1.7) * 2.5 + Math.sin(x / 29 + i * 4.1) * 3.5) : 0);
function drawStrata(top, bot) {
  LAYERS.forEach((l, i) => {
    const y0 = wy(layerStart(l)), y1 = l.to === Infinity ? bot + 8 : wy(l.to) + 8;
    if (y0 - 8 > bot || y1 < top) return;
    ctx.fillStyle = TILES[i];
    for (let x = 0; x < AW; x++) {
      const ys = Math.max(top, y0 + edge(i, x));
      ctx.fillRect(x, ys, 1, Math.min(bot, y1) - ys);
    }
    // each band darkens a step at a time toward its bottom, like stacked sediment
    if (l.to !== Infinity) for (let k = 1; k < 4; k++) {
      const ya = Math.round(y0 + ((y1 - 8 - y0) * k) / 4);
      if (ya < bot && y1 > top) rect('rgba(0,0,0,0.06)', 0, Math.max(top, ya), AW, Math.min(bot, y1) - Math.max(top, ya));
    }
    if (!i || y0 + 10 < top || y0 - 10 > bot) return;
    // seam: dark rim, then the upper layer crumbles into this one
    const up = LAYERS[i - 1];
    for (let x = 0; x < AW; x++) {
      const e = y0 + edge(i, x);
      rect(up.c[1], x, e - 1, 1, 1);
      if (x % 2 === 0) rect(up.c[0], x, e, 1, 1);
      if (x % 3 === 1) rect(up.c[0], x, e + 1, 1, 1);
      if (x % 5 === 2) rect(up.c[1], x, e + 3, 1, 1);
    }
  });
  // the ground's edge: dark frozen topsoil with roots and stones, a thick lumpy snow cap, dead grass poking through
  if (top < SURFACE + 16) {
    const soil = LAYERS[0].c;
    rect('#24160c', 0, SURFACE + 3, AW, 2); // frozen crust under the snow
    rect(soil[1], 0, SURFACE + 5, AW, 3);
    for (let x = 0; x < AW; x++) {
      if (hash(x, 61) < 0.18) rect('#3b2414', x, SURFACE + 5 + Math.floor(hash(x, 62) * 9), 1, 2 + Math.floor(hash(x, 63) * 3)); // roots
      if (hash(x >> 3, 64) < 0.12 && x % 8 < 4) rect(x % 8 < 2 ? '#8b8178' : '#5e564f', x, SURFACE + 7 + Math.floor(hash(x >> 3, 65) * 6), 1, 2); // stones
    }
    for (let x = 0; x < AW; x++) {
      const bump = Math.floor(hash(x >> 2, 7) * 3);
      rect('#f6f9fc', x, SURFACE - 4 - bump, 1, 7 + bump);
      rect('#d6e3ee', x, SURFACE + 1, 1, 1);
      rect('#b7c9d8', x, SURFACE + 2, 1, 1);
      if (hash(x, 66) < 0.05) { const g = 2 + Math.floor(hash(x, 67) * 3); rect('#b49a6a', x, SURFACE - 4 - bump - g, 1, g); rect('#8c7550', x, SURFACE - 4 - bump - 1, 1, 1); } // dead grass
    }
  }
}

function drawDecor(top, bot) {
  const CH = 24;
  for (let c = Math.max(0, Math.floor((top - SURFACE) / CH)); SURFACE + c * CH < bot; c++) {
    for (let k = 0; k < 3; k++) {
      if (hash(c, k + 11) > 0.62) continue;
      const y = SURFACE + c * CH + Math.floor(hash(c, k + 21) * CH), x = Math.floor(hash(c, k + 31) * AW);
      if (y < SURFACE + 6) continue;
      const l = layerAt((y - SURFACE) / PX), seed = hash(c, k + 41), blink = Math.sin(world.t * 3 + x) > 0;
      switch (l.deco) {
        case 'roots':
          for (let j = 0; j < 6 + seed * 8; j++) rect('#3d2a1a', x + Math.round(Math.sin(j / 2 + seed * 9)), y + j, 1, 1);
          break;
        case 'worms': {
          const wig = Math.round(Math.sin(world.t * 2 + x));
          rect(PAL.x, x, y, 2, 1); rect(PAL.x, x + 2, y + wig, 2, 1); rect('#c95a6a', x + 4, y, 1, 1);
          break;
        }
        case 'pebbles': rect('#c78a5e', x, y, 3, 2); rect('#7d4529', x + 3, y + 1, 2, 2); break;
        case 'shells': rect('#e9e0cc', x, y, 3, 1); rect('#e9e0cc', x, y + 1, 1, 1); rect('#e9e0cc', x + 2, y + 1, 1, 1); break;
        case 'bricks':
          rect('#8a8690', x, y, 5, 2); rect('#8a8690', x + 6, y, 4, 2); rect('#8a8690', x + 2, y + 3, 6, 2);
          rect('#4a4750', x, y + 2, 10, 1);
          break;
        case 'boulders':
          rect('#2e2933', x, y, 7, 4); rect('#2e2933', x + 1, y - 1, 5, 6); rect('#6a6272', x + 1, y, 2, 1);
          break;
        case 'gems': {
          const col = seed > 0.5 ? PAL.u : PAL.v;
          rect(col, x, y, 2, 3); rect(col, x + 1, y - 1, 1, 1);
          if (blink) rect('#ffffff', x, y, 1, 1);
          break;
        }
        case 'lava':
          rect(PAL.m, x, y, 5, 2); rect(blink ? PAL.M : PAL.m, x + 1, y, 2, 1); rect('#ff5a1a', x - 1, y + 2, 7, 1);
          break;
        case 'embers': if (blink) rect(PAL.M, x, y, 1, 1); break;
      }
    }
  }
}

// circle spans for the tunnel brush
const span = r => Array.from({ length: r * 2 + 1 }, (_, i) => { const dy = i - r; return [dy, Math.round(Math.sqrt(r * r - dy * dy))]; });
const RIM = span(14), HOLE = span(13); // roomy enough for a chubby groundhog
function drawTunnel(top, m, off = 0) {
  if (!world.started) return;
  const from = Math.max(0, (top - SURFACE) / PX - 40);
  ctx.save(); // the burrow is under the ground: the snow and frozen crust stay on top of it
  ctx.beginPath(); ctx.rect(0, SURFACE + 12, AW, 1e6); ctx.clip();
  for (const [brush, col] of [[RIM, '#000000aa'], [HOLE, '#1c110a']]) {
    ctx.fillStyle = col;
    if (!from) for (let y = SURFACE + 2; y < hy(0); y += 3) for (const [dy, w] of brush) ctx.fillRect(pathX(0) + off - w, y + dy, w * 2 + 1, 1); // the way in
    for (let k = from; k <= m + 4; k += 5) {
      const cx = pathX(k) + off, cy = hy(k);
      for (const [dy, w] of brush) ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
    }
  }
  ctx.restore();
  if (top < SURFACE + 20) { // the burrow's mouth: a small dark opening in the snow, dirt kicked up round its lip
    const x = pathX(0) + off;
    rect('#f6f9fc', x - 9, SURFACE - 7, 19, 3); rect('#d6e3ee', x - 7, SURFACE - 4, 15, 2); // a dip in the snow round the opening
    rect('#1c110a', x - 4, SURFACE - 2, 9, 2); rect('#5a3a22', x - 5, SURFACE - 2, 1, 1); rect('#5a3a22', x + 5, SURFACE - 2, 1, 1);
    rect('#1c110a', x - 3, SURFACE - 1, 7, 14); rect('#000000aa', x - 4, SURFACE, 1, 13); rect('#000000aa', x + 4, SURFACE, 1, 13); // narrow neck down
  }
}

// the dirt that came out of the hole, heaped on the snow beside it
function dirtPile(x0) {
  const soil = LAYERS[0].c;
  [16, 14, 12, 9, 6, 3].forEach((w, r) => {
    for (let i = 0; i < w; i++) {
      const x = x0 + r + i, k = hash(x, r + 70);
      rect(k < 0.25 ? soil[2] : k < 0.6 ? soil[0] : soil[1], x, SURFACE - 4 - r, 1, 1);
    }
  });
  rect('#b7c9d8', x0 + 1, SURFACE - 3, 20, 1); // its dent in the snow
}

// standing on the snow: a long shadow from the sun plus a soft dent right under the feet
function standing(cx, w, hop = 0) {
  ctx.save(); ctx.translate(cx, SURFACE); ctx.transform(1, 0, -2.2, 0.16, 0, 0);
  ctx.drawImage(IMG.shadow, -(IMG.shadow.width >> 1) + 2, -IMG.shadow.height); ctx.restore();
  const r = Math.round(w * 0.42) - hop * 2;
  for (const [dy, k, a] of [[-1, 0.8, 0.22], [0, 1, 0.3], [1, 0.7, 0.18]]) rect(`rgba(40,52,90,${a})`, cx - Math.round(r * k), SURFACE - 1 + dy, Math.round(r * k) * 2 + 1, 1);
}

function drawGroundhog(gx, gy, digging) {
  const boop = world.boop = Math.max(0, world.boop - world.dt * 1.1);
  const peek = world.peek = Math.max(0, world.peek - world.dt); // seconds, any refresh rate
  const look = skinImgs(world.skin), [anim, emote] = POKES[world.skin] || POKES.groundhog;
  // blink every 4 s; every third time it's a slow wink instead
  const ph = world.t % 4, winkTurn = Math.floor(world.t / 4) % 3 === 2;
  const wink = boop <= 0 && winkTurn && ph > 3.4;
  const blink = boop > 0 || (!winkTurn && ph > 3.85);
  const f = world.started && digging ? Math.floor(world.t * 10) % 2 : -1;
  const img = f < 0 ? (wink ? look.sitWink : blink ? look.sitBlink : look.sit) : f ? look.digA : look.digB;
  const w = img.width, h = img.height;
  // feet: on the snow, or near the bottom of the tunnel
  const fy = world.started ? gy + 10 + (f > 0 ? 1 : 0) : SURFACE - 1; // feet pressed into the snow
  const x = gx - (w >> 1), y = fy - h;
  if (!world.started) standing(gx, w); // he saw his shadow
  // breathing squish at rest, then the costume's own poke animation on top
  const breathe = !digging && Math.sin(world.t * 2.2) > 0.55 ? 1 : 0;
  const a = boop > 0 ? ANIMS[anim](1 - boop) : {};
  ctx.save();
  ctx.translate(gx + Math.round(a.dx || 0), fy + Math.round(a.dy || 0));
  if (a.rot) { ctx.translate(0, -h / 2); ctx.rotate(a.rot); ctx.translate(0, h / 2); }
  ctx.scale(a.sx ?? 1, a.sy ?? 1);
  if (peek > 0 && look.costume && world.started) {
    // easter egg: the costume's hood slips off. It was a groundhog all along.
    const hb = img.hb, lift = 10 + Math.round(Math.sin(peek * 3) * 2);
    ctx.drawImage(img, 0, hb, w, h - hb, -(w >> 1), hb - h, w, h - hb);
    ctx.drawImage(IMG.sit, 0, 0, 22, 14, -11, hb - h - 14 + 1, 22, 14);
    ctx.drawImage(img, 0, 0, w, hb, -(w >> 1), -h - lift, w, hb);
  } else if (breathe && !a.sx) { // breathing: the top half settles down a pixel, no stretched pixels
    const cut = Math.round(h * 0.5);
    ctx.drawImage(img, 0, cut, w, h - cut, -(w >> 1), cut - h, w, h - cut);
    ctx.drawImage(img, 0, 0, w, cut, -(w >> 1), 1 - h, w, cut);
  } else ctx.drawImage(img, -(w >> 1), -h);
  ctx.restore();
  if (peek > 0 && look.costume && world.started && Math.floor(peek * 4) % 2) { rect('#ffffff', gx + 15, y - 6, 1, 4); rect('#ffffff', gx + 15, y - 1, 1, 1); }
  // every tap sends up its own emote, so fast taps stack a whole column of hearts
  const e = IMG[emote] || IMG.heart;
  world.emotes = world.emotes.filter(m => (m.age += world.dt) < 1.4);
  for (const m of world.emotes) {
    ctx.globalAlpha = m.age > 1 ? (1.4 - m.age) / 0.4 : 1;
    ctx.drawImage(e, gx - (e.width >> 1) + m.dx + Math.round(Math.sin(m.age * 6 + m.ph) * 2), y - 8 - Math.round(m.age * 26));
  }
  ctx.globalAlpha = 1;
  world.hog = { x, y, w, h };
}

// a friend's groundhog: does its costume's poke animation when someone pokes it, with its emotes floating up
world.mateBoop = {}; world.mateHits = []; world.mateHitsNext = [];
function drawMate(c, img, cx, feet) {
  const st = world.mateBoop[c.id], w = img.width, h = img.height;
  if (st) { st.b = Math.max(0, st.b - world.dt * 1.1); st.emotes = st.emotes.filter(m => (m.age += world.dt) < 1.4); }
  const [anim, emote] = POKES[c.skin] || POKES.groundhog, a = st?.b > 0 ? ANIMS[anim](1 - st.b) : {};
  ctx.save(); ctx.translate(cx + Math.round(a.dx || 0), feet + Math.round(a.dy || 0));
  if (a.rot) { ctx.translate(0, -h / 2); ctx.rotate(a.rot); ctx.translate(0, h / 2); }
  ctx.scale(a.sx ?? 1, a.sy ?? 1); ctx.drawImage(img, -(w >> 1), -h); ctx.restore();
  const e = IMG[emote] || IMG.heart;
  for (const m of st?.emotes || []) {
    ctx.globalAlpha = m.age > 1 ? (1.4 - m.age) / 0.4 : 1;
    ctx.drawImage(e, cx - (e.width >> 1) + m.dx + Math.round(Math.sin(m.age * 6 + m.ph) * 2), feet - h - 8 - Math.round(m.age * 26));
  }
  ctx.globalAlpha = 1;
  world.mateHitsNext.push({ id: c.id, x: cx - (w >> 1), y: feet - h, w, h });
}
function pokeMate(id) {
  const st = world.mateBoop[id] ||= { b: 0, emotes: [] };
  st.b = 1; if (st.emotes.length < 24) st.emotes.push({ age: 0, dx: Math.round((Math.random() - 0.5) * 12), ph: Math.random() * 6 });
}
// tap the groundhog to boop it; tap a friend's to poke them
cv.addEventListener('pointerdown', e => {
  const ax = e.clientX / S, ay = e.clientY / S + Math.round(world.cam), hit = r => r && ax >= r.x - 3 && ax <= r.x + r.w + 3 && ay >= r.y - 3 && ay <= r.y + r.h + 3;
  if (hit(world.hog)) return poke();
  const mate = world.mateHits.find(hit);
  if (mate) { pokeMate(mate.id); world.onPokeMate?.(mate.id); }
});
function poke() {
  world.boop = 1;
  if (world.emotes.length < 24) world.emotes.push({ age: 0, dx: Math.round((Math.random() - 0.5) * 12), ph: Math.random() * 6 });
}

function drawRuler(top, bot) {
  for (let d = 250; wy(d) < bot; d += 250) {
    const y = wy(d); if (y < top) continue;
    rect('rgba(255,255,255,0.35)', AW - (d % 1000 ? 3 : 6), y, d % 1000 ? 3 : 6, 1);
  }
}

function drawSnow(top) {
  if (top > SURFACE) return;
  for (const f of flakes) {
    const x = Math.floor((f.x * AW + Math.sin(world.t + f.y * 9) * 3) % AW);
    const y = Math.floor(top + ((f.y * AH + world.t * 10 * f.s) % AH));
    if (y < SURFACE - 3) rect('#ffffff', x, y, 1, 1);
  }
}

// friends' names float over their heads, in their own colour
const tagBox = document.getElementById('name-tags'), tagEls = new Map(); let tagSeen = new Set();
function tag(p, x, y) {
  let el = tagEls.get(p.id);
  if (!el) { el = document.createElement('span'); tagBox.append(el); tagEls.set(p.id, el); }
  if (el.textContent !== p.name) el.textContent = p.name;
  el.style.color = p.color; el.style.transform = `translate(${Math.round(x * S)}px, ${Math.round((y - 2) * S)}px) translate(-50%, -100%)`;
  tagSeen.add(p.id);
}
function tagsDone() { for (const [id, el] of tagEls) if (!tagSeen.has(id)) { el.remove(); tagEls.delete(id); } tagSeen = new Set(); }

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  world.t += dt; world.dt = dt;
  const climbing = world.started && world.shown > world.target + 0.5; // burrowing back up after a dig
  const digging = world.shown < world.target - 0.5 || climbing;
  if (climbing) world.shown = Math.max(world.target, world.shown - Math.max(320, (world.shown - world.target) * 1.6) * dt);
  else if (digging) world.shown = Math.min(world.target, world.shown + Math.max(220, (world.target - world.shown) * 1.6) * dt);
  if (world.climbUp && world.shown <= 0.5) { // popped out on the snow
    world.climbUp = false; world.started = false; world.shown = world.target = 0; world.lastLayer = null;
    if (!SCENE_REDUCED) for (let i = 0; i < 26; i++) world.particles.push({ rel: true, x: (Math.random() - 0.5) * 14, y: 8,
      vx: (Math.random() - 0.5) * 140, vy: -60 - Math.random() * 90, life: 0.6 + Math.random() * 0.5, s: Math.random() < 0.4 ? 2 : 1, c: i % 3 ? '#ffffff' : '#cfe3f2' });
    world.boop = 1;
    const cb = world.onSurface; world.onSurface = null; cb && cb();
  }
  const m = world.shown;
  const gx = pathX(m), gy = world.started ? hy(m) : SURFACE;
  const wide = innerWidth >= 900; // phones: the card fills the bottom, so the groundhog sits up top
  const camTarget = gy - AH * (climbing ? 0.5 : wide ? (world.started ? 0.28 : 0.42)
    : world.view === 'top' ? 0.82 : world.view === 'lobby' ? 0.3 : world.started ? 0.2 : 0.21);
  world.cam += (camTarget - world.cam) * Math.min(1, dt * (SCENE_REDUCED ? 60 : climbing ? 14 : 4)); // climbing is fast: keep up
  world.shake = Math.max(0, (world.shake || 0) - dt * 8);
  const top = Math.round(world.cam + (world.shake > 0.5 && !SCENE_REDUCED ? (Math.random() < 0.5 ? -1 : 1) : 0)), bot = top + AH;

  ctx.setTransform(1, 0, 0, 1, 0, -top);
  if (top < SURFACE) drawSky(top);
  drawStrata(top, bot);
  drawDecor(top, bot);
  drawRuler(top, bot);
  if (world.started) for (const f of world.friends || []) { // party: friends' own burrows run beside yours, to their real depth
    f.shown = (f.shown ?? f.m ?? 0) + ((f.m || 0) - (f.shown ?? f.m ?? 0)) * Math.min(1, dt * 2);
    drawTunnel(top, f.shown, f.off);
  }
  drawTunnel(top, climbing ? Math.max(m, world.hole || 0) : m); // the hole stays while you climb out
  if (world.started && top < SURFACE + 20) dirtPile(pathX(0) + 17);

  // core glow
  const coreY = wy(7000);
  if (coreY < bot + 40) for (let r = 60; r > 0; r -= 6) rect(`rgba(255,${200 - r * 2},80,${0.06})`, 0, coreY + 60 - r, AW, r * 2);

  // digging: every paw stroke flings a scoop of this layer's dirt up over the shoulders
  const stroke = Math.floor(world.t * 10);
  if (digging && world.started && !SCENE_REDUCED && stroke !== world.stroke) {
    world.stroke = stroke;
    const l = layerAt(m), side = stroke % 2 ? 1 : -1, n = 6 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) world.particles.push({ rel: true, // flies with the groundhog, which is falling fast
      x: side * (6 + Math.random() * 4), y: 4 + Math.random() * 4,
      vx: side * (35 + Math.random() * 70), vy: -70 - Math.random() * 70,
      life: 0.5 + Math.random() * 0.4, s: Math.random() < 0.35 ? 2 : 1, c: l.c[i % 3], hi: l.c[2],
    });
    world.shake = 1; // the ground rumbles a little
  }
  world.particles = world.particles.filter(p => (p.life -= dt) > 0);
  for (const p of world.particles) { p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }

  // underground it gets dark; the groundhog's burrow glows a little
  if (world.started && m > 30) {
    const dark = Math.min(0.6, 0.18 + m / 9000), g = ctx.createRadialGradient(gx, gy, 18, gx, gy, 120);
    g.addColorStop(0, 'rgba(10,5,2,0)'); g.addColorStop(1, `rgba(10,5,2,${dark})`);
    ctx.fillStyle = g; ctx.fillRect(0, Math.max(top, SURFACE + 4), AW, bot - Math.max(top, SURFACE + 4));
  }
  // party: your squad waits on the snow beside you
  if (!world.started) world.crew.forEach((c, i) => {
    const look = skinImgs(c.skin), img = (world.t + i * 1.3) % 4 > 3.85 ? look.sitBlink : look.sit; // they blink too
    const side = i % 2 ? 1 : -1, cx = gx + side * (30 + (i >> 1) * 26);
    const hop = Math.sin(world.t * 3 + i * 1.7) > 0.8 ? 1 : 0, y = SURFACE - 1 - img.height - hop;
    standing(cx, img.width, hop);
    drawMate(c, img, cx, SURFACE - 1 - hop);
    const hp = (world.t + i * 1.9) % 6; // now and then a little heart floats up from a friend
    if (hp < 1.2) { ctx.globalAlpha = hp > 0.8 ? (1.2 - hp) / 0.4 : 1; ctx.drawImage(IMG.heart, cx - side * 12 - (IMG.heart.width >> 1) + Math.round(Math.sin(hp * 6) * 2), y - 6 - Math.round(hp * 18)); ctx.globalAlpha = 1; }
    tag(c, cx, y - top);
  });
  // party: each friend sits at the bottom of their own burrow
  if (world.started) for (const f of world.friends || []) {
    const fx = Math.round(pathX(f.shown) + f.off), fy = hy(f.shown), img = skinImgs(f.skin), busy = f.shown < f.m - 1;
    if (fy < top - 40 || fy > bot + 40) continue; // off screen
    const fr = busy ? (Math.floor(world.t * 10 + f.off) % 2 ? img.digA : img.digB) : (world.t + f.off * 0.05) % 4 > 3.85 ? img.sitBlink : img.sit;
    drawMate(f, fr, fx, fy + 10);
    tag(f, fx, fy + 10 - fr.height - top);
  }
  drawGroundhog(gx, gy, digging);
  world.mateHits = world.mateHitsNext; world.mateHitsNext = [];
  for (const p of world.particles) {
    const x = Math.round(p.x + (p.rel ? gx : 0)), y = Math.round(p.y + (p.rel ? gy : 0));
    rect('#120a05', x + 1, y + 1, p.s || 1, p.s || 1); // tiny shadow so clods read on any layer
    rect(p.c, x, y, p.s || 1, p.s || 1);
    if (p.s === 2) rect(p.hi || p.c, x, y, 1, 1);
  }
  drawSnow(top);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // events
  if (world.started) {
    const ln = m > 0 ? layerAt(m).name : null;
    if (ln && ln !== world.lastLayer) { world.lastLayer = ln; world.onLayer && world.onLayer(ln); }
  }
  world.onFrame && world.onFrame(m);
  tagsDone();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
