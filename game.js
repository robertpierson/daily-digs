// Daily Digs — UI + scene. Logic lives in logic.js, prompts in prompts.js.
const $ = s => document.querySelector(s);
const TIME = 20;
const TODAY = dateKey();
const DAY = dayNumber(TODAY);
const PREP = PROMPTS.map(prepare);
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const URL_SHARE = location.origin + location.pathname;

// ---------- storage ----------
const SKEY = 'daily-digs:v1';
const store = (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || { days: {} }; } catch { return { days: {} }; } })();
const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch {} };

function stats() {
  const keys = Object.keys(store.days);
  const best = keys.reduce((m, k) => Math.max(m, store.days[k].total), 0);
  let streak = 0;
  const d = new Date();
  if (!store.days[dateKey(d)]) d.setDate(d.getDate() - 1);
  while (store.days[dateKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
  return { played: keys.length, best, streak };
}
function renderStats(el) {
  const s = stats();
  el.innerHTML = `<div><b>${s.played}</b>played</div><div><b>${s.streak}</b>streak</div><div><b>${s.best.toLocaleString()}</b>best (m)</div>`;
}

// ---------- world / layers ----------
const LAYERS = [
  { name: 'Topsoil', to: 300, c: '#6b4526', deco: 'worm' },
  { name: 'Clay', to: 1000, c: '#94512f', deco: 'bone' },
  { name: 'Gravel', to: 2000, c: '#6f6359', deco: 'pebbles' },
  { name: 'Limestone', to: 3200, c: '#9d907a', deco: 'fossil' },
  { name: 'Bedrock', to: 4500, c: '#4a4446', deco: 'boulder' },
  { name: 'Crystal Caves', to: 5800, c: '#2f2549', deco: 'gem' },
  { name: 'Magma', to: 7000, c: '#561a0d', deco: 'lava' },
  { name: 'The Core', to: Infinity, c: '#b3320e', deco: 'ember' },
];
const layerAt = m => LAYERS.find(l => m < l.to);
const layerStart = l => { const i = LAYERS.indexOf(l); return i ? LAYERS[i - 1].to : 0; };

const PX = 0.6;          // world px per meter
const SURFACE = 300;     // world y of ground level
const wy = m => SURFACE + m * PX;

const cv = $('#scene'), ctx = cv.getContext('2d');
let W = 0, H = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

const pathX = m => {
  const amp = Math.min(W * 0.22, 130);
  return W / 2 + Math.sin(m / 190) * amp + Math.sin(m / 57 + 1) * amp * 0.25;
};

const world = { shown: 0, target: 0, started: false, angle: Math.PI, cam: 0, particles: [], t: 0, lastLayer: 'Surface' };
const digTo = m => { world.target = m; if (REDUCED) world.shown = m; };

function draw(dt) {
  world.t += dt;
  // advance digging
  const digging = world.shown < world.target - 0.5;
  if (digging) {
    const speed = Math.max(320, (world.target - world.shown) * 2.4);
    world.shown = Math.min(world.target, world.shown + speed * dt);
  }
  const m = world.shown;
  const gx = pathX(m), gy = world.started ? wy(m) : SURFACE - 6;
  const camTarget = gy - H * 0.3;
  world.cam += (camTarget - world.cam) * Math.min(1, dt * (REDUCED ? 60 : 4));
  const cam = world.cam;

  // heading: head follows the tunnel, or peeks up at the surface
  const dx = (pathX(m + 1) - pathX(m - 1)) / 2;
  const want = world.started ? Math.atan2(-dx, PX) : Math.PI;
  world.angle += (want - world.angle) * Math.min(1, dt * 6);

  ctx.save();
  ctx.translate(0, -cam);
  const top = cam, bot = cam + H;

  // sky
  if (top < SURFACE) {
    const g = ctx.createLinearGradient(0, top, 0, SURFACE);
    g.addColorStop(0, '#7cc7f2'); g.addColorStop(1, '#d4effc');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, SURFACE - top);
    ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(W * 0.82, SURFACE - 200, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 3; i++) {
      const cx = ((world.t * 8 + i * W * 0.4) % (W + 200)) - 100, cy = SURFACE - 230 + i * 45;
      ctx.beginPath(); ctx.arc(cx, cy, 18, 0, 7); ctx.arc(cx + 22, cy - 8, 22, 0, 7); ctx.arc(cx + 46, cy, 16, 0, 7); ctx.fill();
    }
    // far hills
    ctx.fillStyle = '#8cc76a';
    ctx.beginPath(); ctx.moveTo(0, SURFACE);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, SURFACE - 30 - Math.sin(x / 140) * 22);
    ctx.lineTo(W, SURFACE); ctx.fill();
  }

  // strata
  LAYERS.forEach((l, i) => {
    const y0 = wy(layerStart(l)), y1 = l.to === Infinity ? bot + 50 : wy(l.to) + 20;
    if (y0 - 20 > bot || y1 < top) return;
    ctx.fillStyle = l.c;
    ctx.beginPath(); ctx.moveTo(0, y1);
    for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, y0 + Math.sin(x / 45 + i * 2) * 7 + Math.sin(x / 13 + i) * 3);
    ctx.lineTo(W, y1); ctx.fill();
  });

  // grass
  if (top < SURFACE + 20) {
    ctx.fillStyle = '#5da33f'; ctx.fillRect(0, SURFACE - 6, W, 14);
    ctx.strokeStyle = '#4b8c31'; ctx.lineWidth = 2;
    for (let x = 4; x < W; x += 9) { ctx.beginPath(); ctx.moveTo(x, SURFACE - 4); ctx.lineTo(x + 2, SURFACE - 12 - (x * 7 % 6)); ctx.stroke(); }
  }

  // specks + decorations, deterministic per chunk
  const CH = 90;
  for (let c = Math.max(0, Math.floor(top / CH)); c * CH < bot; c++) {
    if ((c + 1) * CH < SURFACE + 10) continue;
    const r = rng(c * 7919 + 17);
    for (let i = 0; i < 16; i++) {
      const x = r() * W, y = c * CH + r() * CH, s = 1 + r() * 3;
      if (y < SURFACE + 8) continue;
      ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, s, s);
    }
    if (r() < 0.55) {
      const y = c * CH + r() * CH, x = r() * W;
      if (y > SURFACE + 25) decorate(layerAt((y - SURFACE) / PX).deco, x, y, r);
    }
  }

  // tunnel
  if (world.started && m > 0) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pathX(0), SURFACE - 4);
    const from = Math.max(0, (top - SURFACE) / PX - 60);
    if (from > 0) ctx.moveTo(pathX(from), wy(from));
    for (let k = from; k < m; k += 6) ctx.lineTo(pathX(k), wy(k));
    ctx.lineTo(gx, gy);
    ctx.strokeStyle = 'rgba(18,9,4,0.55)'; ctx.lineWidth = 44; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 30; ctx.stroke();
  }
  // burrow hole
  ctx.fillStyle = '#1d0f06';
  ctx.beginPath(); ctx.ellipse(pathX(0), SURFACE + 2, 26, 9, 0, 0, 7); ctx.fill();

  // depth ruler
  ctx.font = '600 12px Fredoka, sans-serif'; ctx.textAlign = 'right';
  for (let d = 250; wy(d) < bot; d += 250) {
    const y = wy(d); if (y < top) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(W - (d % 1000 ? 10 : 18), y, d % 1000 ? 10 : 18, 2);
    if (d % 500 === 0) ctx.fillText(`${d.toLocaleString()} m`, W - 22, y + 4);
  }

  // core glow
  const coreY = wy(7000);
  if (coreY < bot + 200) {
    const g = ctx.createRadialGradient(W / 2, coreY + 260, 20, W / 2, coreY + 260, 420);
    g.addColorStop(0, 'rgba(255,230,120,0.95)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, coreY - 200, W, 900);
  }

  // dirt particles
  if (digging && !REDUCED && world.started) {
    const col = layerAt(m).c;
    for (let i = 0; i < 3; i++) world.particles.push({
      x: gx + (Math.random() - 0.5) * 20, y: gy + 18, vx: (Math.random() - 0.5) * 240, vy: -60 - Math.random() * 160, life: 0.7, c: col,
    });
  }
  world.particles = world.particles.filter(p => (p.life -= dt) > 0);
  for (const p of world.particles) {
    p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 4, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(p.x, p.y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // groundhog
  groundhog(gx, gy, world.angle, digging);
  ctx.restore();

  // HUD
  $('#depth').textContent = Math.round(m).toLocaleString();
  const ln = m <= 0 ? 'Surface' : layerAt(m).name;
  $('#layer').textContent = ln;
  if (ln !== world.lastLayer) {
    if (world.started && ln !== 'Surface') toast(`Entering: ${ln}`);
    world.lastLayer = ln;
  }
}

function decorate(kind, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  switch (kind) {
    case 'worm':
      ctx.strokeStyle = '#e59a9a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-14, 0);
      ctx.quadraticCurveTo(-7, -7 + Math.sin(world.t * 3 + x) * 3, 0, 0); ctx.quadraticCurveTo(7, 7, 14, 0); ctx.stroke();
      break;
    case 'bone':
      ctx.rotate(r() * 3); ctx.fillStyle = '#efe6d2';
      ctx.fillRect(-12, -2.5, 24, 5);
      [[-12, -3], [-12, 3], [12, -3], [12, 3]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(a, b, 3.5, 0, 7); ctx.fill(); });
      break;
    case 'pebbles':
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#8c8279', '#5c534c', '#a39a90'][i % 3];
        ctx.beginPath(); ctx.ellipse(i * 9 - 14, (i % 2) * 5, 6, 4.5, i, 0, 7); ctx.fill();
      }
      break;
    case 'fossil':
      ctx.strokeStyle = 'rgba(60,45,30,0.6)'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let a = 0; a < 14; a += 0.2) ctx.lineTo(Math.cos(a) * a * 1.2, Math.sin(a) * a * 1.2);
      ctx.stroke();
      break;
    case 'boulder':
      ctx.fillStyle = '#353032';
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.lineTo(-14, -12); ctx.lineTo(6, -16); ctx.lineTo(22, -2); ctx.lineTo(14, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(-10, -9, 12, 3);
      break;
    case 'gem': {
      const hue = [180, 280, 320, 200][Math.floor(r() * 4)];
      ctx.shadowColor = `hsl(${hue},90%,65%)`; ctx.shadowBlur = 14 + Math.sin(world.t * 2 + x) * 6;
      ctx.fillStyle = `hsl(${hue},80%,62%)`;
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(9, -2); ctx.lineTo(0, 14); ctx.lineTo(-9, -2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(4, -2); ctx.lineTo(0, 0); ctx.fill();
      break;
    }
    case 'lava':
      ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#ff8c1f';
      ctx.beginPath(); ctx.ellipse(0, 0, 16 + Math.sin(world.t * 2 + x) * 2, 8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.ellipse(-3, -2, 6, 3, 0, 0, 7); ctx.fill();
      break;
    case 'ember':
      ctx.fillStyle = '#ffe08a'; ctx.globalAlpha = 0.5 + Math.sin(world.t * 4 + x) * 0.4;
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
      break;
  }
  ctx.restore();
}

// Groundhog drawn head-down (+y), rotated to face the dig direction.
function groundhog(x, y, ang, digging) {
  const t = world.t, wob = digging ? Math.sin(t * 30) * 0.12 : Math.sin(t * 2) * 0.04;
  ctx.save(); ctx.translate(x, y); ctx.scale(1.35, 1.35); ctx.rotate(ang + wob);
  const fur = '#8a5a2e', dark = '#5e3b1c', light = '#d8b48a';
  // tail
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, -30, 6, 9, 0, 0, 7); ctx.fill();
  // back paws
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.ellipse(-13, -20, 6, 5, 0.4, 0, 7); ctx.ellipse(13, -20, 6, 5, -0.4, 0, 7); ctx.fill();
  // body
  ctx.fillStyle = fur; ctx.beginPath(); ctx.ellipse(0, -6, 18, 24, 0, 0, 7); ctx.fill();
  ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(0, -4, 10, 16, 0, 0, 7); ctx.fill();
  // front paws (swing while digging)
  const sw = digging ? Math.sin(t * 28) * 5 : 0;
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.ellipse(-14, 22 + sw, 5, 7, 0.3, 0, 7); ctx.ellipse(14, 22 - sw, 5, 7, -0.3, 0, 7); ctx.fill();
  ctx.strokeStyle = '#f1e7d6'; ctx.lineWidth = 1.5;
  [-1, 1].forEach(s => { const py = 28 + (s < 0 ? sw : -sw); for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(s * 14 + k * 2.5, py); ctx.lineTo(s * 14 + k * 3, py + 4); ctx.stroke(); } });
  // head
  ctx.fillStyle = fur; ctx.beginPath(); ctx.arc(0, 18, 14, 0, 7); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(-10, 9, 4.5, 0, 7); ctx.arc(10, 9, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = light; ctx.beginPath(); ctx.ellipse(0, 27, 8, 6.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1608'; ctx.beginPath(); ctx.ellipse(0, 31, 3.5, 2.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fffdf6'; ctx.fillRect(-2.6, 33, 2.4, 4.5); ctx.fillRect(0.2, 33, 2.4, 4.5);
  // eyes
  ctx.fillStyle = '#140a03';
  ctx.beginPath(); ctx.arc(-6, 20, 2.4, 0, 7); ctx.arc(6, 20, 2.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5.3, 21, 0.9, 0, 7); ctx.arc(6.7, 21, 0.9, 0, 7); ctx.fill();
  ctx.restore();
}

let last = performance.now();
(function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  draw(dt);
  requestAnimationFrame(loop);
})(last);

// ---------- UI ----------
let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800);
}
function show(id) { ['home', 'play', 'end'].forEach(s => { $('#' + s).hidden = s !== id; }); }

$('#daynum').textContent = `#${DAY}`;

let mode, order, idx, results, depth, timerStart, raf, locked;
const input = $('#answer');

function resetWorld(m = 0, started = false) {
  world.shown = world.target = m; world.started = started; world.particles = [];
  world.angle = started ? 0 : Math.PI; world.lastLayer = m ? layerAt(m).name : 'Surface';
}

function startDig(m) {
  mode = m;
  order = m === 'daily' ? dailyIndices(DAY, PREP.length) : shuffled(PREP.length, (Math.random() * 1e9) | 0).slice(0, PER_DAY);
  idx = 0; results = []; depth = 0;
  resetWorld(0, true);
  show('play');
  nextPrompt();
}

function nextPrompt() {
  const p = PREP[order[idx]];
  $('#qnum').textContent = `${mode === 'daily' ? '' : 'Practice · '}Dig ${idx + 1} of ${PER_DAY}`;
  $('#question').textContent = p.q;
  $('#answer-form').hidden = false; $('#reveal').hidden = true;
  input.value = ''; input.disabled = false; feedback('');
  input.focus();
  timerStart = performance.now(); locked = false;
  tick();
}

function tick() {
  if (locked) return;
  const left = Math.max(0, TIME - (performance.now() - timerStart) / 1000);
  $('#bar').style.transform = `scaleX(${left / TIME})`;
  $('#bar').classList.toggle('low', left < 5);
  $('#time').textContent = Math.ceil(left);
  if (left <= 0) return finish(null);
  raf = requestAnimationFrame(tick);
}

function feedback(msg) { $('#feedback').textContent = msg; }

$('#answer-form').addEventListener('submit', e => {
  e.preventDefault();
  if (locked || !input.value.trim()) return;
  const r = match(PREP[order[idx]], input.value);
  if (!r) {
    feedback("Our dirt database doesn't know that one. Try another!");
    input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
    input.select();
    return;
  }
  finish(r);
});

function finish(r) {
  locked = true; cancelAnimationFrame(raf);
  input.disabled = true;
  const p = PREP[order[idx]];
  const m = r ? meters(r.rank, p.answers.length) : 0;
  results.push({ q: p.q, a: r ? r.display : null, m });
  depth += m; digTo(depth);

  const t = tier(m);
  $('#gain').textContent = r ? `+${m.toLocaleString()} m` : 'Time!';
  $('#gain-label').textContent = r ? t.label : '0 m this round';
  $('#your').innerHTML = r ? `You said <b>${esc(r.display)}</b>` : 'The clock ran out.';
  const common = p.answers.slice(0, 3).map(a => `<b>${esc(a.display)}</b>`).join(', ');
  const rare = p.answers[p.answers.length - 1].display;
  $('#hints').innerHTML = `Most common: ${common}<br>Deepest dirt: <b>${esc(rare)}</b>`;
  feedback('');
  $('#answer-form').hidden = true; $('#reveal').hidden = false;
  const next = $('#next');
  next.textContent = idx < PER_DAY - 1 ? 'Keep digging' : 'See how deep you got';
  next.disabled = true; setTimeout(() => { next.disabled = false; next.focus(); }, 450);
}

$('#next').addEventListener('click', () => { idx++; idx < PER_DAY ? nextPrompt() : end(); });

function end() {
  const total = results.reduce((s, r) => s + r.m, 0);
  if (mode === 'daily') { store.days[TODAY] = { total, results }; save(); }
  showEnd(total, results, mode === 'daily');
}

function showEnd(total, res, daily) {
  show('end');
  $('#end-title').textContent = daily ? `Daily Digs #${DAY}` : 'Practice dig';
  $('#final-depth').textContent = total.toLocaleString();
  $('#final-layer').textContent = total >= 7000 ? 'You reached the core!' : `Reached the ${layerAt(Math.max(1, total)).name}`;
  $('#grid').innerHTML = res.map(r =>
    `<span class="t${tier(r.m).level}" style="height:${8 + r.m / 25}px" title="${r.m} m"></span>`).join('');
  $('#recap').innerHTML = res.map(r =>
    `<li><span>${esc(r.q)}</span>${r.a ? `<b>${esc(r.a)}</b>` : '—'} <span>${r.m} m</span></li>`).join('');
  $('#share').hidden = !daily;
  $('#share').onclick = () => share(total, res);
  renderStats($('#end-stats'));
  countdown();
}

async function share(total, res) {
  const text = `Daily Digs #${DAY}: dug ${total.toLocaleString()} m\n${res.map(r => r.m).join(' / ')}\n${URL_SHARE}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Copied to clipboard!'); }
  } catch { /* user cancelled */ }
}

let cdT;
function countdown() {
  clearInterval(cdT);
  const tickCd = () => {
    const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
    const s = Math.max(0, Math.floor((mid - now) / 1000));
    if (s === 0) return location.reload();
    const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
    $('#next-dig').textContent = `Next daily dig in ${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  };
  tickCd(); cdT = setInterval(tickCd, 1000);
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); }

function home() {
  cancelAnimationFrame(raf); locked = true;
  const done = store.days[TODAY];
  if (done) { resetWorld(done.total, true); showEnd(done.total, done.results, true); return; }
  resetWorld(0, false);
  show('home');
  renderStats($('#stats'));
}

$('#start-daily').addEventListener('click', () => startDig('daily'));
$('#start-practice').addEventListener('click', () => startDig('practice'));
$('#again').addEventListener('click', () => startDig('practice'));
$('#home-btn').addEventListener('click', home);

home();
