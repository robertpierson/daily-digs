// Daily Digs pixel-art scene: snowy surface, strata, tunnel, groundhog, finds.
// Everything is drawn at low resolution (1 art pixel = S screen pixels) and scaled up crisp.

const SCENE_REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  // side-view digger: chubby plush in profile, paws paddling the dirt
  side: [
    '...............KKK..........',
    '..............KfffKKKK......',
    '..............KfRfffffKK....',
    '..KK...KKKKKKKKfRfffffffK...',
    '.KFFKKKfffffffKfffffzefffK..',
    'KFFFKfqqqqqfffffffffeeKfffK.',
    'KFFFffqqqqqfffffffffeeffffK.',
    '.KFfffffffffffffffffffffQnnK',
    '.KfffffffffffffffffffffQQQQK',
    '.KfffffffffffffffffRRfQQQQQK',
    '.KffffffffffffffffffffQQQQQK',
    '.KfffffffffffffffffffffQQwK.',
    '.KFfffffffffffffffFfffffKK..',
    '..KfffffffffffffffffffKK....',
    '...KfffffQQQQQQQfKKKKfffK...',
    '....KFffQQQQQQQQK..KfffffK..',
    '...KFFFFQQQQQQKK....KQfQK...',
    '...KQQFFKKKKKK.......KKK....',
    '....KKKK....................',
    '............................',
  ],
  sideA: [
    '...............KKK..........',
    '..............KfffKKKK......',
    '..............KfRfffffKK....',
    '..KK...KKKKKKKKfRfffffffK...',
    '.KFFKKKfffffffKfffffzefffK..',
    'KFFFKfqqqqqfffffffffeeKfffK.',
    'KFFFffqqqqqfffffffffeeffffK.',
    '.KFfffffffffffffffffffffQnnK',
    '.KfffffffffffffffffffffQQQQK',
    '.KfffffffffffffffffRRfQQQQQK',
    '.KffffffffffffffffffffQQQQQK',
    '.KfffffffffffffffffffffQQwK.',
    '.KFfffffffffffffffFfffffKK..',
    '..KfffffffffffffffffffKfffK.',
    '...KfffffQQQQQQQfKKKKKfffffK',
    '....KFffQQQQQQQQK.....KQfQK.',
    '...KFFFFQQQQQQKK.......KKK..',
    '...KQQFFKKKKKK..............',
    '....KKKK....................',
    '............................',
  ],
  sideB: [
    '...............KKK..........',
    '..............KfffKKKK......',
    '..............KfRfffffKK....',
    '..KK...KKKKKKKKfRfffffffK...',
    '.KFFKKKfffffffKfffffzefffK..',
    'KFFFKfqqqqqfffffffffeeKfffK.',
    'KFFFffqqqqqfffffffffeeffffK.',
    '.KFfffffffffffffffffffffQnnK',
    '.KfffffffffffffffffffffQQQQK',
    '.KfffffffffffffffffRRfQQQQQK',
    '.KffffffffffffffffffffQQQQQK',
    '.KfffffffffffffffffffffQQwK.',
    '.KFfffffffffffffffFfffffKK..',
    '..KfffffffffffffffffffKK....',
    '...KfffffQQQQQQQfKKKKKK.....',
    '....KFffQQQQQQQQK..KfffK....',
    '...KFFFFQQQQQQKK..KfffffK...',
    '...KQQFFKKKKKK.....KQfQK....',
    '....KKKK............KKK.....',
    '............................',
  ],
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
  // worm costume: a pink segmented suit, no ears, no paws
  wormSide: [
    '............................',
    '............................',
    '............................',
    '............................',
    '............................',
    '....................KKKKK...',
    '...............KKKKKqFqqqK..',
    '...........KKKKqqqFqqFqqqqK.',
    '..KKKKKKKKKqFqqQQQFffFfzeffK',
    '.KqFqqFqqFqfFfQQQQFffFfeeffK',
    '.KfFffFffFffFfQQQQFffFfffffK',
    '.KfFffFffFffFfQQQQFffFfffRRK',
    '.KfFffFffFffFfQQQQFffFffffK.',
    '.KfFffFffFffFfQQQQFffFfffK..',
    '.KfFffFffFffFfQKKKKKKKKKK...',
    '.KfFffFffFfKKKK.............',
    '..KKKKKKKKK.................',
    '............................',
    '............................',
    '............................',
  ],
  wormSideA: [
    '............................',
    '............................',
    '............................',
    '............................',
    '............................',
    '............................',
    '........KKKKKKKKKK..........',
    '.....KKKqFqqFqqqqqKKKKKKK...',
    '..KKKqFqfFffFfQQQQFqqFqqqK..',
    '.KqFqfFffFffFfQQQQFffFqqqqK.',
    '.KfFffFffFffFfQQQQFffFfzeffK',
    '.KfFffFffFffFfQQQQFffFfeeffK',
    '.KfFffFffFffFfQQQQFffFfffffK',
    '.KfFffFffFffFfQQQQFffFfffRRK',
    '.KfFffFfKKKKKKKKKKFffFffffK.',
    '.KfFfKKK..........KKfFfffK..',
    '..KKK...............KKKKK...',
    '............................',
    '............................',
    '............................',
  ],
  wormSideB: [
    '............................',
    '............................',
    '............................',
    '............................',
    '............................',
    '............................',
    '..KKKKKKKKK.................',
    '.KqFqqFqqFqKKKK.....KKKKK...',
    '.KfFffFffFfqFqqKKKKKqFqqqK..',
    '.KfFffFffFffFfQqqqFqqFqqqqK.',
    '.KfFffFffFffFfQQQQFffFfzeffK',
    '.KfFffFffFffFfQQQQFffFfeeffK',
    '.KfFffFffFffFfQQQQFffFfffffK',
    '.KfFffFffFffFfQQQQFffFfffRRK',
    '..KKKKKKKKKfFfQQQQFffFffffK.',
    '...........KKKKQQQFffFfffK..',
    '...............KKKKKKKKKK...',
    '............................',
    '............................',
    '............................',
  ],
  wormSit: [
    '..........KK..........',
    '........KKffKK........',
    '.......KffffffK.......',
    '......KqfffffffK......',
    '.....KqqffffffffK.....',
    '.....KqqffffffffK.....',
    '.....KqzefffzeffK.....',
    '.....KqeefffeeffK.....',
    '.....KqqffffffffK.....',
    '.....KRqffnfffRfK.....',
    '.....KqqfKfKffffK.....',
    '.....KqqffffffffK.....',
    '.....KQQQQQQQQQQK.....',
    '.....KQQQQQQQQQQK.....',
    '.....KqqffffffffK.....',
    '.KKKKKFFFFFFFFFFKKKKK.',
    'KffFffFffFffFffFKfFffK',
    'KffFffFffFffFffFffFffK',
    'KffFffFffFffFffFffFffK',
    'KffFffFffFffFffFffFffK',
    'KffFffFffFffFffFffFffK',
    '.KKKKKKKKKKKKKKKKKKKK.',
  ],
  heart: ['.RR.RR.', 'RzRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'],
  carrot: ['..gG.g..', '...gGg..', '..kgGk..', '.koook..', '.kooook.', '.koook..', '..kook..', '..kook..', '...kok..', '...kk...'],
  door: ['...kkkk...', '..khhhhk..', '.khHhhHhk.', '.khHhhHhk.', 'khhHhhHhhk', 'khhHhhHyhk', 'khhHhhHhhk', 'khhHhhHhhk', 'khhHhhHhhk', 'kkkkkkkkkk'],
  pot: ['..kkkkkk..', '..kpppPk..', '...kppk...', '..kppppk..', '.kppPPppk.', 'kppppppPPk', 'kpPPppppPk', '.kppppPPk.', '..kppppk..', '...kkkk...'],
  boot: ['..kkkk....', '..khhk....', '..khhk....', '..khhk....', '..khhk....', '..khhhkk..', '.khhhhhhk.', 'khhhhhhhhk', 'kHHHHHHHHk', '.kkkkkkkk.'],
  ammonite: ['...kkkk...', '..kssssk..', '.ksSSSSsk.', 'ksSkkkSSsk', 'ksSksSkSsk', 'ksSkSSkSsk', 'ksSSkkSSsk', '.ksSSSSsk.', '..kssssk..', '...kkkk...'],
  skull: ['...kkkkkkk....', '..kcccccccck..', '.kcckkccccccck', 'kcccekccccccck', 'kcccccccccccck', 'kccckckckckcck', '.kcwkwkwkwkwk.', '..kkkkkkkkkk..'],
  chest: ['..kkkkkkkk..', '.khhhhhhhhk.', 'khhhhhhhhhhk', 'kyyyyyyyyyyk', 'khhhhyyhhhhk', 'khhhhkkhhhhk', 'khhhhhhhhhhk', 'kyyyyyyyyyyk', 'kHHHHHHHHHHk', 'kkkkkkkkkkkk'],
  tablet: ['.kkkkkk.', 'kssssssk', 'ksSSsSsk', 'kssssssk', 'ksSsSSsk', 'kssssssk', 'ksSSsSsk', 'kssssssk', 'kSSSSSSk', '.kkkkkk.'],
  tusk: ['kk..........', 'kcck........', '.kccck......', '..kcccck....', '...kccccckk.', '....kkccccck', '......kkkkk.'],
  crystal: ['....kk....', '...kuuk...', '...kuUk...', '..kuuUUk..', '..kuuUUk..', '..kuuUUk..', '.kkuuUUk..', 'kvvkuUUkk.', 'kvVvkUkuuk', 'kvVvkkuuUk', '.kvvk.kuUk', '..kk...kk.'],
  shroom: ['..kkkk..', '.kxzxxk.', 'kxxxxzxk', 'kkkkkkkk', '...kck..', '...kck..', '..kccck.', '..kkkkk.'],
  salamander: ['..........kk..', 'kk...kkkkkmMk.', 'kmkkkmmmmmmmek', '.kmmmmkmmkmmk.', '..kk.k.kk.kk..'],
  egg: ['..kkkk..', '.kmMmmk.', 'kmmmrmmk', 'kmrmmmMk', 'kmmmmrmk', 'kmMmmmmk', 'kmmrmmmk', '.kmmmmk.', '..kkkk..'],
};

function bakeSprite(rows, recolor) {
  const w = rows[0].length, h = rows.length;
  rows.forEach((r, i) => { if (r.length !== w) console.error('sprite row width', i, r); });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    x.fillStyle = recolor || PAL[ch]; x.fillRect(i, y, 1, 1);
  }));
  return c;
}
const IMG = Object.fromEntries(Object.entries(SPR).map(([k, v]) => [k, bakeSprite(v)]));
// blink: happy closed eyes (^ ^): eye rows go to fur, the lowest eye row becomes a dark line
const blinkRows = rows => {
  const eyes = rows.map((r, i) => (/[ez]/.test(r) ? i : -1)).filter(i => i >= 0), last = eyes[eyes.length - 1];
  return rows.map((r, i) => (i === last ? r.replace(/[ez]/g, 'K') : eyes.includes(i) ? r.replace(/[ez]/g, 'f') : r));
};
IMG.sitBlink = bakeSprite(blinkRows(SPR.sit));
IMG.shadow = bakeSprite(SPR.sit, 'rgba(40,52,90,0.28)');

// ---------- costumes ----------
// The groundhog dresses up and pretends to be something else. Each costume recolors the plush
// (map: palette char -> color) and adds a pattern on the fur. Eyes, nose and blush stay groundhog.
// snow leopard: long fluffy tail curled over its back (replaces the groundhog's stubby tail)
const LEOPARD_TAIL = ['.KKKK..', 'KFFFFK.', 'KFKKFFK', 'KFK..K.', 'KFFKKKK'];
const withTail = rows => rows.map((r, y) => (y < 5 ? LEOPARD_TAIL[y] + r.slice(7) : r));
// rosettes: little broken diamonds of dark fur, scattered on an offset grid
function rosette(x, y, w) {
  if (w === 28 ? x >= 17 : y <= 11 && x >= 3 && x <= 18) return null; // keep the face clean
  const j = Math.round((y - 2) / 5), cy = 5 * j + 2, o = (j & 1) * 4;
  const cx = Math.round((x - o) / 8) * 8 + o, dx = x - cx, dy = y - cy;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  return dx === ((cx + cy) % 3) - 1 && dy === 0 ? null : '#55555e'; // leave one gap so it reads as a ring
}
const SKINS = {
  groundhog: { name: 'Just a groundhog', cost: 0, blurb: 'No disguise. Bold.' },
  worm: { name: 'Worm', cost: 25, blurb: 'Totally a worm. Worms dig. Nothing to see here.',
    map: { K: '#7a2a3a', f: '#f2939f', F: '#d06a7a', q: '#f9b8c1', Q: '#e2707f', n: '#7a2a3a' },
    rows: { side: SPR.wormSide, sideA: SPR.wormSideA, sideB: SPR.wormSideB, sit: SPR.wormSit } },
  leopard: { name: 'Snow leopard', cost: 60, blurb: 'A fearsome snow leopard. That happens to burrow.',
    map: { K: '#3d3d44', f: '#ebe8df', F: '#c9c5b8', q: '#f7f5ef', Q: '#ffffff', n: '#d98a96' },
    pattern: rosette, rows: { side: withTail(SPR.side), sideA: withTail(SPR.sideA), sideB: withTail(SPR.sideB) } },
};
const FUR = new Set('fFqQ');
function costume(rows, skin) {
  const k = SKINS[skin];
  if (!k || !k.map) return bakeSprite(rows);
  const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const x = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    x.fillStyle = (FUR.has(ch) && k.pattern && k.pattern(i, y, row.length)) || k.map[ch] || PAL[ch];
    x.fillRect(i, y, 1, 1);
  }));
  return c;
}
const skinCache = {};
function skinImgs(skin) {
  const R = (SKINS[skin] && SKINS[skin].rows) || {};
  const sit = R.sit || SPR.sit;
  return skinCache[skin] ||= {
    side: costume(R.side || SPR.side, skin), sideA: costume(R.sideA || SPR.sideA, skin), sideB: costume(R.sideB || SPR.sideB, skin),
    sit: costume(sit, skin), sitBlink: costume(blinkRows(sit), skin),
  };
}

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

const FINDS = [
  { m: 130, name: 'a lost carrot', img: 'carrot', side: 1 },
  { m: 520, name: "a mole's front door", img: 'door', side: -1 },
  { m: 1050, name: 'an ancient clay pot', img: 'pot', side: 1 },
  { m: 1400, name: 'somebody\'s old boot', img: 'boot', side: -1 },
  { m: 1850, name: 'an ammonite fossil', img: 'ammonite', side: 1 },
  { m: 2300, name: 'a dinosaur skull', img: 'skull', side: -1 },
  { m: 2800, name: 'a pirate chest', img: 'chest', side: 1 },
  { m: 3300, name: 'a mystery stone tablet', img: 'tablet', side: -1 },
  { m: 3900, name: 'a mammoth tusk', img: 'tusk', side: 1 },
  { m: 4800, name: 'a giant crystal', img: 'crystal', side: -1 },
  { m: 5300, name: 'glowing mushrooms', img: 'shroom', side: 1 },
  { m: 6000, name: 'a lava salamander', img: 'salamander', side: -1 },
  { m: 6600, name: 'a dragon egg', img: 'egg', side: 1 },
];
const findsAbove = m => FINDS.filter(f => f.m <= m);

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
const pathX = m => {
  const amp = Math.min(AW * 0.2, 40);
  const cx = innerWidth >= 900 ? AW * 0.66 : AW / 2; // wide screens: UI panel sits left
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
  for (let k = 0; k < 6; k++) { // light pebbles with a shadow pixel
    const px = Math.floor(r(k + 200) * T), py = Math.floor(r(k + 260) * T);
    x.fillStyle = l.c[2]; x.fillRect(px, py, 2, 1);
    x.fillStyle = l.c[1]; x.fillRect(px, py + 1, 2, 1);
  }
  return ctx.createPattern(c, 'repeat');
});

const world = { skin: 'groundhog', peek: 0, boop: 0, hog: null, shown: 0, target: 0, started: false, cam: 0, particles: [], t: 0, onFind: null, onLayer: null, lastLayer: null, found: 0 };
function digTo(m) { world.target = m; if (SCENE_REDUCED) world.shown = m; }
function resetWorld(m = 0, started = false) {
  Object.assign(world, { shown: m, target: m, started, particles: [], lastLayer: m ? layerAt(m).name : null, found: findsAbove(m).length });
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
  for (let r = 11; r >= 0; r--) {
    const w = Math.round(Math.sqrt(121 - r * r));
    rect(r > 9 ? '#ffe3a1' : '#fff1c9', sx - w, sy - r, w * 2, 1); rect(r > 9 ? '#ffe3a1' : '#fff1c9', sx - w, sy + r, w * 2, 1);
  }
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

function drawStrata(top, bot) {
  LAYERS.forEach((l, i) => {
    const y0 = wy(layerStart(l)), y1 = l.to === Infinity ? bot + 2 : wy(l.to) + 4;
    if (y0 - 4 > bot || y1 < top) return;
    const jag = x => (i ? Math.floor(hash(x >> 1, i) * 4) : 0);
    ctx.fillStyle = TILES[i];
    for (let x = 0; x < AW; x++) {
      const ys = Math.max(top, y0 + jag(x));
      ctx.fillRect(x, ys, 1, Math.min(bot, y1) - ys);
    }
    if (i && y0 + 4 >= top) for (let x = 0; x < AW; x++) rect(LAYERS[i - 1].c[1], x, y0 + jag(x) - 1, 1, 1);
  });
  // snow cap + burrow mound
  if (top < SURFACE + 6) {
    for (let x = 0; x < AW; x++) {
      const bump = Math.floor(hash(x >> 2, 7) * 2);
      rect('#f4f8fb', x, SURFACE - 3 - bump, 1, 5 + bump);
      rect('#c9d9e6', x, SURFACE + 2, 1, 1);
    }
    const hx = pathX(0);
    rect('#5e4330', hx - 9, SURFACE - 3, 18, 3); rect('#735239', hx - 7, SURFACE - 4, 14, 1);
    rect('#140c07', hx - 6, SURFACE - 2, 12, 5);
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
function drawTunnel(top, m) {
  if (!world.started || m <= 0) return;
  const from = Math.max(0, (top - SURFACE) / PX - 40);
  for (const [brush, col] of [[RIM, '#000000aa'], [HOLE, '#140c07']]) {
    ctx.fillStyle = col;
    for (let k = from; k <= m + 4; k += 5) {
      const cx = pathX(k), cy = wy(k);
      for (const [dy, w] of brush) ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
    }
  }
}

function drawFinds(top, bot) {
  for (const f of FINDS) {
    const y = wy(f.m);
    if (y < top - 20 || y > bot + 20) continue;
    const img = IMG[f.img], x = pathX(f.m) + f.side * 22 - (img.width >> 1);
    const lit = world.shown >= f.m;
    ctx.globalAlpha = lit ? 1 : 0.35;
    ctx.drawImage(img, x, y - (img.height >> 1));
    ctx.globalAlpha = 1;
    if (lit && Math.sin(world.t * 4 + f.m) > 0.85) rect('#ffffff', x + img.width - 2, y - (img.height >> 1), 1, 1);
  }
}

function drawGroundhog(gx, gy, digging) {
  const boop = world.boop = Math.max(0, world.boop - 1 / 60);
  const peek = world.peek = Math.max(0, world.peek - world.dt); // seconds, any refresh rate
  const look = skinImgs(world.skin);
  if (!world.started) {
    const blink = boop > 0 || (world.t % 4) > 3.85;
    // slow breathing squish, plus a big squash when booped
    const sq = boop > 0.6 ? 2 : boop > 0 || Math.sin(world.t * 2.2) > 0.55 ? 1 : 0;
    const w = 22 + sq * 2, h = 22 - sq, x = gx - 11 - sq, y = SURFACE - 24 + sq;
    // he saw his shadow
    ctx.save(); ctx.translate(gx, SURFACE - 2); ctx.transform(1, 0, -0.9, 0.5, 0, 0);
    ctx.drawImage(IMG.shadow, 0, -22); ctx.restore();
    ctx.drawImage(blink ? look.sitBlink : look.sit, x, y, w, h);
    if (boop > 0) ctx.drawImage(IMG.heart, gx - 3 + Math.round(Math.sin(boop * 12)), y - 9 - Math.round((1 - boop) * 10));
    world.hog = { x, y, w, h };
    return;
  }
  const f = digging ? Math.floor(world.t * 12) % 2 : -1;
  const key = f < 0 ? 'side' : f ? 'sideA' : 'sideB';
  const x = gx - 14, y = gy - 12 + (digging && f ? 1 : 0);
  // face the way the tunnel is heading
  if (digging) world.face = pathX(world.shown + 30) < gx ? -1 : 1;
  if (world.face < 0) { ctx.save(); ctx.translate(2 * gx, 0); ctx.scale(-1, 1); }
  if (peek > 0 && world.skin !== 'groundhog') {
    // easter egg: the costume's head slips off. It was a groundhog all along.
    ctx.drawImage(look[key], 0, 0, 14, 20, x, y, 14, 20);
    ctx.drawImage(IMG[key], 14, 0, 14, 20, x + 14, y, 14, 20);
    ctx.drawImage(look[key], 14, 0, 14, 8, x + 11, y - 10 - Math.round(Math.sin(peek * 3) * 2), 14, 8); // the costume head, lifted
  } else ctx.drawImage(look[key], x, y);
  if (world.face < 0) ctx.restore();
  if (peek > 0 && world.skin !== 'groundhog' && Math.floor(peek * 4) % 2) { rect('#ffffff', gx + 16 * (world.face || 1), y - 12, 1, 4); rect('#ffffff', gx + 16 * (world.face || 1), y - 7, 1, 1); }
  if (boop > 0) ctx.drawImage(IMG.heart, gx - 3, y - 8 - Math.round((1 - boop) * 10));
  world.hog = { x, y, w: 28, h: 20 };
}

// tap the groundhog to boop it
cv.addEventListener('pointerdown', e => {
  const h = world.hog, ax = e.clientX / S, ay = e.clientY / S + Math.round(world.cam);
  if (h && ax >= h.x - 3 && ax <= h.x + h.w + 3 && ay >= h.y - 3 && ay <= h.y + h.h + 3) world.boop = 1;
});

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

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  world.t += dt; world.dt = dt;
  const digging = world.shown < world.target - 0.5;
  if (digging) world.shown = Math.min(world.target, world.shown + Math.max(320, (world.target - world.shown) * 2.4) * dt);
  const m = world.shown;
  const gx = pathX(m), gy = world.started ? wy(m) : SURFACE;
  const camTarget = gy - AH * (world.started ? 0.28 : 0.42);
  world.cam += (camTarget - world.cam) * Math.min(1, dt * (SCENE_REDUCED ? 60 : 4));
  const top = Math.round(world.cam), bot = top + AH;

  ctx.setTransform(1, 0, 0, 1, 0, -top);
  if (top < SURFACE) drawSky(top);
  drawStrata(top, bot);
  drawDecor(top, bot);
  drawRuler(top, bot);
  drawTunnel(top, m);
  drawFinds(top, bot);

  // core glow
  const coreY = wy(7000);
  if (coreY < bot + 40) for (let r = 60; r > 0; r -= 6) rect(`rgba(255,${200 - r * 2},80,${0.06})`, 0, coreY + 60 - r, AW, r * 2);

  if (digging && world.started && !SCENE_REDUCED) {
    const l = layerAt(m);
    for (let i = 0; i < 2; i++) world.particles.push({ x: gx + (Math.random() - 0.5) * 14, y: gy + 8, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, life: 0.6, c: l.c[i % 3] });
  }
  world.particles = world.particles.filter(p => (p.life -= dt) > 0);
  for (const p of world.particles) { p.vy += 200 * dt; p.x += p.vx * dt; p.y += p.vy * dt; rect(p.c, Math.round(p.x), Math.round(p.y), 1, 1); }

  drawGroundhog(gx, gy, digging);
  drawSnow(top);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // events
  if (world.started) {
    const ln = m > 0 ? layerAt(m).name : null;
    if (ln && ln !== world.lastLayer) { world.lastLayer = ln; world.onLayer && world.onLayer(ln); }
    const n = findsAbove(m).length;
    if (n > world.found) { world.found = n; world.onFind && world.onFind(FINDS[n - 1]); }
  }
  world.onFrame && world.onFrame(m);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
