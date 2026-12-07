// Daily Digs pixel-art scene: snowy surface, strata, tunnel, groundhog, finds.
// Everything is drawn at low resolution (1 art pixel = S screen pixels) and scaled up crisp.

const SCENE_REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- palette + sprites ----------
const PAL = {
  k: '#24150c', b: '#8d5a32', d: '#6a4123', l: '#d8b08a', e: '#0e0805', n: '#3b2214', w: '#fff8ec',
  c: '#efe3cf', o: '#e8762b', g: '#6cbf45', G: '#3d7a2a', y: '#f2c14e', Y: '#b8862b', r: '#b8432d',
  s: '#a3a7ab', S: '#6b7178', p: '#c0703f', P: '#7d4428', u: '#8ce3f5', U: '#3b8fb8', v: '#c99af5',
  V: '#7d4fc0', m: '#ff8a2a', M: '#ffe08a', h: '#7a5232', H: '#4a3020', x: '#f07a8a', z: '#ffffff',
};

const SPR = {
  dig: [
    '......kk......',
    '.....kddk.....',
    '....kkddkk....',
    '...kbbbbbbk...',
    '..kbbbbbbbbk..',
    '..kbbbbbbbbk..',
    '.kbbbbllbbbbk.',
    '.kbbbllllbbbk.',
    '.kbbbllllbbbk.',
    '.kbbbllllbbbk.',
    '.kbbbbllbbbbk.',
    '..kbbbbbbbbk..',
    '..kdbbbbbbdk..',
    '.kddkbbbbkddk.',
    '.kdkbebbebkdk.',
    '..kkbbbbbbkk..',
    '...kbbllbbk...',
    '...kbllllbk...',
    '....klnnlk....',
    '.....kwwk.....',
    '......kk......',
  ],
  sit: [
    '..kk......kk..',
    '.kddk....kddk.',
    '.kdbbkkkkbbdk.',
    'kbbbbbbbbbbbbk',
    'kbbebbbbbbebbk',
    'kbbbbbllbbbbbk',
    '.kbbbllllbbbk.',
    '.kbbblnnlbbbk.',
    '..kbbbwwbbbk..',
    '..kbbbbbbbbk..',
    '.kbbllllllbbk.',
    '.kbcllllllcbk.',
    '.kbbllllllbbk.',
    '.kbbllllllbbk.',
    '.kbbbllllbbbk.',
    '..kbbbbbbbbk..',
    '..kddk..kddk..',
    '..kkkk..kkkk..',
  ],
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
IMG.sitBlink = bakeSprite(SPR.sit.map(r => r.replace(/e/g, 'b')));
IMG.shadow = bakeSprite(SPR.sit, 'rgba(40,52,90,0.28)');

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
  S = Math.max(2, Math.round(Math.min(innerWidth, innerHeight * 1.2) / 190));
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

// textured tile per layer
const TILES = LAYERS.map((l, i) => {
  const T = 32, c = document.createElement('canvas'); c.width = c.height = T;
  const x = c.getContext('2d'); x.fillStyle = l.c[0]; x.fillRect(0, 0, T, T);
  for (let yy = 0; yy < T; yy++) for (let xx = 0; xx < T; xx++) {
    const h = hash(xx + i * 97, yy);
    if (h < 0.07) { x.fillStyle = l.c[1]; x.fillRect(xx, yy, 2, 1); }
    else if (h > 0.955) { x.fillStyle = l.c[2]; x.fillRect(xx, yy, 1, 1); }
  }
  return ctx.createPattern(c, 'repeat');
});

const world = { shown: 0, target: 0, started: false, cam: 0, particles: [], t: 0, onFind: null, onLayer: null, lastLayer: null, found: 0 };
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
    ctx.fillStyle = TILES[i];
    for (let x = 0; x < AW; x++) {
      const jag = i ? Math.floor(hash(x >> 1, i) * 4) : 0;
      const ys = Math.max(top, y0 + jag);
      ctx.fillRect(x, ys, 1, Math.min(bot, y1) - ys);
      if (i && y0 + jag >= top) rect(LAYERS[i - 1].c[1], x, y0 + jag - 1, 1, 1);
    }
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
const RIM = span(7), HOLE = span(6);
function drawTunnel(top, m) {
  if (!world.started || m <= 0) return;
  const from = Math.max(0, (top - SURFACE) / PX - 40);
  for (const [brush, col] of [[RIM, '#000000aa'], [HOLE, '#140c07']]) {
    ctx.fillStyle = col;
    for (let k = from; k <= m; k += 5) {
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
  if (!world.started) {
    const blink = (world.t % 4) > 3.85;
    const x = gx - 7, y = SURFACE - 19 + (Math.sin(world.t * 2) > 0.6 ? -1 : 0);
    // he saw his shadow
    ctx.save(); ctx.translate(x + 9, SURFACE - 1); ctx.transform(1, 0, -0.9, 0.55, 0, 0);
    ctx.drawImage(IMG.shadow, 0, -18); ctx.restore();
    ctx.drawImage(blink ? IMG.sitBlink : IMG.sit, x, y);
    return;
  }
  const x = gx - 7, y = gy - 14 + (digging ? Math.round(Math.sin(world.t * 40)) : 0);
  ctx.drawImage(IMG.dig, x, y);
  // arms paddle while digging: [outline col, fur col, length offset]
  const a = digging ? Math.round(Math.sin(world.t * 30) * 2) : 0;
  [[x - 2, x - 1, a], [x + 15, x + 14, -a]].forEach(([ok, fur, off]) => {
    rect(PAL.k, ok, y + 11, 1, 8 + off);
    rect(PAL.d, fur, y + 11, 1, 8 + off);
    rect(PAL.c, Math.min(ok, fur), y + 19 + off, 2, 1);
  });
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

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  world.t += dt;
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
    for (let i = 0; i < 2; i++) world.particles.push({ x: gx + (Math.random() - 0.5) * 10, y: gy + 6, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, life: 0.6, c: l.c[i % 3] });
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
