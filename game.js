// Daily Digs UI. Scene in scene.js, logic in logic.js, AI judge in judge.js, prompts in prompts.js.
const $ = s => document.querySelector(s);
const TIME = 20;
const TODAY = dateKey();
const DAY = dayNumber(TODAY);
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
  el.innerHTML = `<div><b>${s.played}</b>digs</div><div><b>${s.streak}</b>streak</div><div><b>${s.best.toLocaleString()}</b>best (m)</div>`;
}

// ---------- scene hooks ----------
let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2000);
}
world.onLayer = name => toast(`Entering ${name}`);
world.onFind = f => toast(`Found ${f.name}!`);
world.onFrame = m => {
  $('#depth').textContent = Math.round(m).toLocaleString();
  $('#layer').textContent = m > 0 ? layerAt(m).name : 'The Surface';
};

function show(id) { ['home', 'shop', 'locker', 'play', 'end'].forEach(s => { $('#' + s).hidden = s !== id; }); }
$('#daynum').textContent = `#${DAY}`;
$('#howto').open = innerWidth >= 900; // phones: folded so the groundhog shows

let mode, order, idx, results, depth, timerStart, raf, locked, judging, shovels;
const SHOVELS = 3; // endless mode: run out of time this many times and the dig is over
const input = $('#answer');

// Play starts right away. The AI judge loads in the background; until it's ready, Wikipedia judges alone.
const judgeProgress = (f, text) => { $('#ai-status').textContent = `${text}... ${Math.round(f * 100)}%`; };
let aiOK = false;
function wakeJudge() {
  if (!aiOK) return;
  loadJudge(judgeProgress).then(() => { $('#ai-status').textContent = 'The AI judge is awake.'; })
    .catch(e => { $('#ai-status').textContent = `The AI judge could not start (${e.message}). Wikipedia is judging instead.`; });
}
function startDig(m) {
  wakeJudge();
  mode = m;
  order = m === 'daily' ? dailyIndices(DAY, PROMPTS.length) : shuffled(PROMPTS.length, (Math.random() * 1e9) | 0);
  idx = 0; results = []; depth = 0; shovels = SHOVELS;
  resetWorld(0, true);
  show('play');
  nextPrompt();
}
const lastPrompt = () => (mode === 'daily' ? idx >= PER_DAY - 1 : shovels <= 0);

function nextPrompt() {
  const q = PROMPTS[order[idx % order.length]];
  $('#qnum').textContent = mode === 'daily' ? `Prompt ${idx + 1} of ${PER_DAY}`
    : `Endless · Prompt ${idx + 1} · Shovels left: ${shovels}${judgeBackend ? '' : ' · AI judge loading'}`;
  $('#question').textContent = q;
  $('#answer-form').hidden = false; $('#reveal').hidden = true;
  input.value = ''; input.disabled = false; feedback('');
  input.focus();
  timerStart = performance.now(); locked = false; judging = false;
  tick();
}

function tick() {
  if (locked) return;
  if (judging) { raf = requestAnimationFrame(tick); return; } // clock pauses while the AI thinks
  const left = Math.max(0, TIME - (performance.now() - timerStart) / 1000);
  $('#bar').style.width = `${(left / TIME) * 100}%`;
  $('#bar').classList.toggle('low', left < 5);
  $('#time').textContent = Math.ceil(left);
  if (left <= 0) return finish(null);
  raf = requestAnimationFrame(tick);
}

function feedback(msg) { $('#feedback').textContent = msg; }

$('#answer-form').addEventListener('submit', async e => {
  e.preventDefault();
  const typed = input.value.trim();
  if (locked || judging || !typed) return;
  judging = true; input.disabled = true; feedback('');
  const t0 = performance.now();
  $('#judging').hidden = false;
  let r;
  try { r = await judge(PROMPTS[order[idx % order.length]], typed); } catch (err) { r = null; console.error(err); }
  judging = false; $('#judging').hidden = true;
  timerStart += performance.now() - t0;
  if (locked) return;
  input.disabled = false; input.focus();
  if (!r || !r.valid || !closeEnough(typed, r.answer)) {
    feedback(!r ? 'The judge hiccuped. Try again!'
      : `The groundhog doesn't buy that one${r.why ? ` (${r.why})` : ''}. Try another!`);
    input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
    input.select();
    return;
  }
  finish(r, typed);
});

function finish(r, typed) {
  locked = true; cancelAnimationFrame(raf);
  input.disabled = true;
  const q = PROMPTS[order[idx % order.length]];
  const m = r ? meters(r.rarity, r.answer) : 0;
  if (!r && mode === 'endless') shovels--;
  results.push({ q, a: r ? r.answer : null, m });
  depth += m; digTo(depth);

  const t = tier(m);
  if (r && t.level >= 4 && world.skin !== 'groundhog') { // a great answer: the disguise slips
    setTimeout(() => { world.peek = 3; toast('Wait... is that a groundhog in there?'); }, 1300); // after the dig's layer toasts
  }
  $('#gain').textContent = r ? `+${m.toLocaleString()} m` : 'Time!';
  $('#gain-label').textContent = r ? t.label : 'Not a scratch';
  $('#gain-label').className = `t${t.level}`;
  $('#your').innerHTML = !r ? (mode === 'endless' ? `The clock ran out. ${shovels ? `${shovels} shovel${shovels > 1 ? 's' : ''} left.` : 'Out of shovels!'}` : 'The clock ran out.')
    : norm(typed) !== norm(r.answer) ? `You typed <i>${esc(typed)}</i>, we dug up <b>${esc(r.answer)}</b>`
    : `You said <b>${esc(r.answer)}</b>`;
  $('#hints').innerHTML = r && r.what ? `The judge says: ${esc(r.what)}.` : '';
  feedback('');
  $('#answer-form').hidden = true; $('#reveal').hidden = false;
  const next = $('#next');
  next.textContent = lastPrompt() ? 'See how deep you got' : 'Keep digging';
  next.disabled = true; setTimeout(() => { next.disabled = false; next.focus(); }, 450);
}

$('#next').addEventListener('click', () => { if (lastPrompt()) return end(); idx++; nextPrompt(); });

function end() {
  const total = results.reduce((s, r) => s + r.m, 0);
  if (mode === 'daily') store.days[TODAY] = { total, results };
  else store.endlessBest = Math.max(store.endlessBest || 0, total);
  const earned = coinsFor(results, mode === 'daily');
  store.coins += earned;
  save();
  showEnd(total, results, mode === 'daily');
  $('#earned').textContent = `+${earned} coins! You have ${store.coins}. Spend them in the Box shop.`;
}

function showEnd(total, res, daily) {
  show('end');
  $('#earned').textContent = '';
  $('#end-title').textContent = daily ? `Daily Digs #${DAY}` : `Endless burrow · ${res.length} answers · best ever ${(store.endlessBest || 0).toLocaleString()} m`;
  $('#final-depth').textContent = total.toLocaleString();
  $('#final-layer').textContent = total >= 7000 ? 'You dug all the way to the core!' : `Your groundhog reached the ${layerAt(Math.max(1, total)).name}`;
  const finds = findsAbove(total);
  $('#finds').textContent = finds.length ? `Finds: ${finds.map(f => f.name.replace(/^(a|an|somebody's) /, '')).join(', ')}` : 'No finds yet. Dig deeper tomorrow!';
  $("#grid").innerHTML = (daily ? res : res.slice(-20)).map(r =>
    `<span class="t${tier(r.m).level}" style="height:${6 + r.m / 22}px" title="${r.m} m"></span>`).join('');
  const shown = daily ? res : [...res].sort((a, b) => b.m - a.m).slice(0, 7); // endless: deepest 7
  $('#recap').innerHTML = shown.map(r =>
    `<li><span>${esc(r.q)}</span><b>${r.a ? esc(r.a) : '—'}</b><em>${r.m} m</em></li>`).join('');
  $('#share').hidden = !daily;
  $('#share').onclick = () => share(total, res);
  renderStats($('#end-stats'));
  countdown();
}

async function share(total, res) {
  const best = res.reduce((a, b) => (b.m > a.m ? b : a));
  const text = `Daily Digs #${DAY}\nMy groundhog dug ${total.toLocaleString()} m to the ${layerAt(Math.max(1, total)).name}\nDeepest dig: ${tier(best.m).label}\n${URL_SHARE}`;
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
    $('#next-dig').textContent = `Next dig in ${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  };
  tickCd(); cdT = setInterval(tickCd, 1000);
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); }

function home() {
  cancelAnimationFrame(raf); locked = true; judging = false;
  const done = store.days[TODAY];
  if (done) { resetWorld(done.total, true); showEnd(done.total, done.results, true); return; }
  resetWorld(0, false);
  show('home');
  renderStats($('#stats'));
}

canRunAI().then(ok => {
  aiOK = ok;
  if (!ok) { $('#ai-status').textContent = "This browser can't run the AI judge, so Wikipedia judges alone. Chrome or Edge on a computer gets the AI."; return; }
  if (localStorage.getItem('daily-digs:judge-ready')) wakeJudge(); // cached: wake it now
});

// ---------- coins, boxes, locker ----------
// Coins per answer by rank (Not a scratch .. One in a groundhogillion). Endless pays half.
const COIN_TIER = [0, 1, 3, 6, 10, 15];
const coinsFor = (res, daily) => { const c = res.reduce((s, r) => s + COIN_TIER[tier(r.m).level], 0); return daily ? c : Math.floor(c / 2); };
const RARITY = {
  common: { w: 50, color: '#d9d2c3', refund: 3 }, uncommon: { w: 28, color: '#7fd67f', refund: 6 },
  rare: { w: 14, color: '#6ab7ff', refund: 12 }, epic: { w: 6, color: '#c99af5', refund: 25 },
  legendary: { w: 1, color: '#ffd36b', refund: 50 },
};
const COSTUMES = {
  groundhog: { rarity: 'common', blurb: 'No disguise. Bold.' },
  bunny: { rarity: 'common', blurb: 'Hops? Sure. Digs? Suspiciously well.' },
  raccoon: { rarity: 'uncommon', blurb: 'A masked bandit. A very real raccoon.' },
  fox: { rarity: 'rare', blurb: 'A sly red fox. Please ignore the teeth.' },
  redpanda: { rarity: 'epic', blurb: 'The fluffiest disguise in the forest.' },
  penguin: { rarity: 'common', blurb: "Can't fly. Can dig. Totally normal penguin." },
  polar: { rarity: 'uncommon', blurb: 'Big, white, and definitely not a groundhog.' },
  arcticfox: { rarity: 'rare', blurb: 'Blends into the snow. Mostly.' },
  leopard: { rarity: 'epic', blurb: 'A fearsome snow leopard. That happens to burrow.' },
  dragon: { rarity: 'rare', blurb: 'Breathes fire. Allegedly.' },
  unicorn: { rarity: 'epic', blurb: 'Magical. Sparkly. Has buck teeth.' },
  golden: { rarity: 'legendary', blurb: 'A solid gold groundhog suit. Blinding.' },
};
const costumeName = id => (id === 'groundhog' ? 'Just a groundhog' : COSTUME_ART[id].name);
const BOXES = [
  { id: 'forest', name: 'Forest Box', cost: 25, color: '#86c95f', dark: '#4e7f35', items: ['bunny', 'raccoon', 'fox', 'redpanda'] },
  { id: 'snowy', name: 'Snowy Box', cost: 40, color: '#8fd0f0', dark: '#4f8fb0', items: ['penguin', 'polar', 'arcticfox', 'leopard'] },
  { id: 'mythic', name: 'Mythic Box', cost: 75, color: '#c99af5', dark: '#7d4fc0', items: ['dragon', 'unicorn', 'golden'] },
];
const odds = box => { const t = box.items.reduce((s, id) => s + RARITY[COSTUMES[id].rarity].w, 0); return box.items.map(id => [id, RARITY[COSTUMES[id].rarity].w / t]); };

// saves from before boxes: carrots become coins, the old worm suit is refunded, the leopard is kept
if (store.coins == null) {
  store.coins = (store.carrots ?? Object.values(store.days).reduce((s, d) => s + coinsFor(d.results, true), 0))
    + ((store.owned || []).includes('worm') ? 25 : 0);
  store.locker = (store.owned || []).includes('leopard') ? { leopard: 1 } : {};
  delete store.carrots; delete store.owned;
  save();
}
store.locker ||= {};
world.skin = COSTUME_ART[store.skin] ? store.skin : 'groundhog';

// draw a costume into a canvas sized to fit it (silhouette for ones you don't have yet)
function paintCostume(c, id, locked) {
  const img = skinImgs(id).sit;
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  if (locked) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1a110a'; x.fillRect(0, 0, c.width, c.height); }
}
function boxArt(c, box) {
  const b = bakeSprite(SPR.chest, null, { ...PAL, h: box.color, H: box.dark });
  c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0);
}

function renderShop() {
  $('#coins').textContent = store.coins;
  $('#boxes').innerHTML = BOXES.map(b => `<div class="box" style="--box:${b.color}"><canvas data-box="${b.id}"></canvas>
    <div><b>${b.name}</b><div class="odds">${odds(b).map(([id, p]) =>
      `<span title="${esc(costumeName(id))}"><canvas data-c="${id}"></canvas>${p < 0.1 ? (p * 100).toFixed(1) : Math.round(p * 100)}%</span>`).join('')}</div></div>
    <button class="btn primary" data-open="${b.id}" ${store.coins < b.cost ? 'disabled' : ''}>${b.cost} coins</button></div>`).join('');
  document.querySelectorAll('#boxes canvas[data-box]').forEach(c => boxArt(c, BOXES.find(b => b.id === c.dataset.box)));
  document.querySelectorAll('#boxes canvas[data-c]').forEach(c => paintCostume(c, c.dataset.c, !store.locker[c.dataset.c]));
}
function renderLocker() {
  const ids = Object.keys(COSTUMES), have = ids.filter(id => id === 'groundhog' || store.locker[id]);
  $('#locker-count').textContent = `${have.length} / ${ids.length} found`;
  $('#locker-grid').innerHTML = ids.map(id => {
    const own = id === 'groundhog' || store.locker[id], r = RARITY[COSTUMES[id].rarity];
    return `<button type="button" data-wear="${id}" class="${world.skin === id ? 'on' : ''}" style="--r:${r.color}" ${own ? '' : 'disabled'}
      title="${own ? esc(COSTUMES[id].blurb) : 'Not found yet'}"><canvas data-c="${id}"></canvas>${own ? esc(costumeName(id)) : '???'}${store.locker[id] > 1 ? `<small>x${store.locker[id]}</small>` : ''}</button>`;
  }).join('');
  document.querySelectorAll('#locker-grid canvas').forEach(c => paintCostume(c, c.dataset.c, !(c.dataset.c === 'groundhog' || store.locker[c.dataset.c])));
}
function wear(id) {
  world.skin = store.skin = id; save();
  world.boop = 1;
  toast(id === 'groundhog' ? 'Back to being a groundhog.' : `Now a totally real ${costumeName(id).toLowerCase()}.`);
}
$('#locker-grid').addEventListener('click', e => { const b = e.target.closest('[data-wear]'); if (b && !b.disabled) { wear(b.dataset.wear); renderLocker(); } });

let prize = null;
$('#boxes').addEventListener('click', e => {
  const id = e.target.dataset.open, box = BOXES.find(b => b.id === id);
  if (!box || store.coins < box.cost) return;
  store.coins -= box.cost;
  let roll = Math.random();
  prize = odds(box).find(([, p]) => (roll -= p) < 0)?.[0] || box.items[0];
  const r = RARITY[COSTUMES[prize].rarity], dupe = !!store.locker[prize];
  store.locker[prize] = (store.locker[prize] || 0) + 1;
  if (dupe) store.coins += r.refund;
  save(); renderShop();
  // the show: box shakes, pops open, costume bounces out
  const o = $('#opening'), boxC = $('#open-box'), pc = $('#open-prize');
  o.hidden = false; o.querySelector('.open-card').style.setProperty('--r', r.color);
  boxArt(boxC, box); boxC.hidden = false; pc.hidden = true;
  ['#open-rarity', '#open-name', '#open-note'].forEach(s => { $(s).textContent = ''; });
  $('#open-btns').hidden = true;
  boxC.classList.remove('shake'); void boxC.offsetWidth; boxC.classList.add('shake');
  setTimeout(() => {
    boxC.hidden = true; pc.hidden = false;
    paintCostume(pc, prize);
    pc.style.width = pc.width * 6 + 'px';
    $('#open-rarity').textContent = COSTUMES[prize].rarity.toUpperCase();
    $('#open-rarity').style.color = r.color;
    $('#open-name').textContent = costumeName(prize);
    $('#open-note').textContent = dupe ? `Already had one! Sold the spare for ${r.refund} coins.` : COSTUMES[prize].blurb;
    $('#open-btns').hidden = false;
    $('#open-wear').hidden = world.skin === prize;
    $('#open-ok').focus();
  }, SCENE_REDUCED ? 0 : 950);
});
const closeOpening = () => { $('#opening').hidden = true; };
$('#open-ok').addEventListener('click', closeOpening);
$('#open-wear').addEventListener('click', () => { wear(prize); closeOpening(); });
const openShop = () => { renderShop(); show('shop'); };
const openLocker = () => { renderLocker(); show('locker'); };
['#open-shop', '#open-shop2', '#to-shop'].forEach(s => $(s).addEventListener('click', openShop));
['#open-locker', '#open-locker2', '#to-locker'].forEach(s => $(s).addEventListener('click', openLocker));
['#shop-back', '#locker-back'].forEach(s => $(s).addEventListener('click', home));

$('#start-daily').addEventListener('click', () => startDig('daily'));
$('#start-practice').addEventListener('click', () => startDig('endless'));
$('#again').addEventListener('click', () => startDig('endless'));
$('#home-btn').addEventListener('click', home);

home();
