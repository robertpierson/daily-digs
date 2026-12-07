// Daily Digs UI. Scene in scene.js, logic in logic.js, AI judge in judge.js, prompts in prompts.js.
const $ = s => document.querySelector(s);
// Difficulty = seconds per prompt (the clock pauses while the judge thinks). Less time pays more coins.
const DIFFS = {
  chill: { name: 'Chill', time: 45, mult: 1 }, normal: { name: 'Normal', time: 30, mult: 1 },
  hard: { name: 'Hard', time: 20, mult: 1.5 }, frantic: { name: 'Frantic', time: 12, mult: 2 },
};
let TIME = 30;
const TODAY = dateKey();
const DAY = dayNumber(TODAY);
const URL_SHARE = location.origin + location.pathname;

// ---------- storage ----------
// /admin opens a sandbox (?admin) with its own save, so testing never touches real progress
const ADMIN = new URLSearchParams(location.search).has('admin');
const SKEY = ADMIN ? 'daily-digs:admin' : 'daily-digs:v1';
const store = (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || { days: {} }; } catch { return { days: {} }; } })();
const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch {} };
if (!DIFFS[store.diff]) store.diff = 'normal';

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
world.onFrame = m => {
  $('#depth').textContent = Math.round(m).toLocaleString();
  $('#layer').textContent = m > 0 ? layerAt(m).name : 'The Surface';
};

const SECTIONS = ['home', 'packs', 'party', 'locker', 'shop', 'pass', 'play', 'end'];
function show(id) {
  SECTIONS.forEach(s => { $('#' + s).hidden = s !== id; });
  $('#tabs').hidden = id === 'play';
  // phones: menu pages sit up top with the groundhog below; play keeps the card at the bottom
  world.view = document.body.dataset.view = id === 'play' ? 'play' : ['packs', 'party', 'locker', 'shop', 'pass'].includes(id) ? 'top' : 'lobby';
  const tab = id === 'end' ? 'home' : id;
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}
$('#daynum').textContent = `#${DAY}`;
$('#howto').open = innerWidth >= 900; // phones: folded so the groundhog shows

let mode, qs, pack, idx, results, depth, timerStart, raf, locked, judging, shovels;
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
const seed = () => (Math.random() * 1e9) | 0;
// prompts: daily = same 7 for everyone, endless = whole pool shuffled, pack/party = 7 given
function startDig(m, list, partyTime) {
  wakeJudge();
  mode = m;
  TIME = partyTime || DIFFS[store.diff].time;
  qs = m === 'daily' ? dailyIndices(DAY, PROMPTS.length).map(i => PROMPTS[i])
    : m === 'endless' ? shuffled(PROMPTS.length, seed()).map(i => PROMPTS[i]) : list;
  idx = 0; results = []; depth = 0; shovels = SHOVELS;
  $('#party-board').hidden = m !== 'party';
  if (m === 'party') { partyMe({ total: 0, n: 0, done: false }); renderBoard(); }
  resetWorld(0, true);
  show('play');
  nextPrompt();
}
const lastPrompt = () => (mode === 'endless' ? shovels <= 0 : idx >= qs.length - 1);
const curQ = () => qs[idx % qs.length];

function nextPrompt() {
  const q = curQ();
  $('#qnum').textContent = mode === 'endless' ? `Endless · Prompt ${idx + 1} · Shovels left: ${shovels}${judgeBackend ? '' : ' · AI judge loading'}`
    : `${mode === 'pack' ? PACKS[pack].name + ' · ' : mode === 'party' ? 'Party · ' : ''}Prompt ${idx + 1} of ${qs.length}`;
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

// dirt clods fly off the answer box as you type
const DIRT = ['#8d5a37', '#6a4123', '#b16d45', '#5e4330', '#c78a5e'];
input.addEventListener('input', e => {
  if (SCENE_REDUCED || e.inputType?.startsWith('delete')) return;
  const form = $('#answer-form'), r = input.getBoundingClientRect(), fr = form.getBoundingClientRect();
  const caret = Math.min(r.width - 20, 14 + input.value.length * 10.5 - input.scrollLeft);
  for (let k = 0; k < 3; k++) {
    const c = document.createElement('i');
    c.className = 'clod';
    c.style.cssText = `left:${r.left - fr.left + caret}px;top:${r.top - fr.top + 6}px;--c:${DIRT[(Math.random() * DIRT.length) | 0]};`
      + `--dx:${Math.round((Math.random() - 0.5) * 50)}px;--up:${-18 - Math.round(Math.random() * 22)}px`;
    form.appendChild(c);
    c.addEventListener('animationend', () => c.remove());
  }
});

$('#answer-form').addEventListener('submit', async e => {
  e.preventDefault();
  const typed = input.value.trim();
  if (locked || judging || !typed) return;
  judging = true; input.disabled = true; feedback('');
  const t0 = performance.now();
  $('#judging').hidden = false;
  let r;
  try { r = await judge(curQ(), typed); } catch (err) { r = null; console.error(err); }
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
  const q = curQ();
  const m = r ? meters(r.rarity, r.answer) : 0;
  if (!r && mode === 'endless') shovels--;
  results.push({ q, a: r ? r.answer : null, m });
  depth += m; digTo(depth);
  if (mode === 'party') partyMe({ total: depth, n: results.length });

  const t = tier(m);
  if (r && t.level >= 4 && world.skin !== 'groundhog') { // a great answer: the disguise slips
    setTimeout(() => { world.peek = 3; toast('Wait... is that a groundhog in there?'); }, 1300); // after the dig's layer toasts
  }
  $('#gain').textContent = r ? `+${m.toLocaleString()} m` : 'Time!';
  $('#gain-label').textContent = r ? t.label : 'Not a scratch';
  $('#gain-label').className = `t${t.level}`;
  $('#gain').className = `t${t.level}`;
  document.querySelectorAll('#ladder i, #ladder-names span').forEach((el, i) => {
    const k = (i % 5) + 1;
    el.className = k <= t.level ? `on t${k}${k === t.level ? ' now' : ''}` : '';
  });
  // rare answers should feel rare
  const card = $('#play');
  card.classList.remove('glow', 't3', 't4', 't5'); document.body.classList.remove('quake');
  if (t.level >= 3) { void card.offsetWidth; card.classList.add('glow', `t${t.level}`); }
  if (t.level >= 3) burst(getComputedStyle(document.documentElement).getPropertyValue(`--t${t.level}`).trim(), t.level * 14);
  if (t.level === 5 && !SCENE_REDUCED) { void document.body.offsetWidth; document.body.classList.add('quake'); }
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
  if (mode === 'daily') { store.days[TODAY] = { total, results }; store.bestStreak = Math.max(store.bestStreak || 0, stats().streak); }
  if (mode === 'endless') store.endlessBest = Math.max(store.endlessBest || 0, total);
  const earned = Math.round(coinsFor(results, mode === 'daily') * (mode === 'party' ? 1 : DIFFS[store.diff].mult));
  store.coins += earned;
  save();
  showEnd(total, results, mode);
  if (mode === 'party') partyMe({ total, n: results.length, done: true });
  $('#earned').textContent = `+${earned} coins! You have ${store.coins}. Spend them in the Shop.`;
}

function showEnd(total, res, kind) {
  const daily = kind === 'daily';
  show('end');
  $('#earned').textContent = '';
  $('#end-title').textContent = daily ? `Daily Digs #${DAY}` : kind === 'pack' ? `${PACKS[pack].name} preset`
    : kind === 'party' ? `Party dig · code ${party.code}` : `Endless burrow · ${res.length} answers · best ever ${(store.endlessBest || 0).toLocaleString()} m`;
  $('#party-results').hidden = kind !== 'party'; renderBoard();
  $('#again').textContent = kind === 'pack' ? `Another ${PACKS[pack].name} round` : kind === 'party' ? 'Back to the party' : 'Endless burrow';
  $('#again').onclick = () => (kind === 'pack' ? startPack(pack) : kind === 'party' ? openTab('party') : startDig('endless'));
  $('#final-depth').textContent = total.toLocaleString();
  $('#final-layer').textContent = total >= 7000 ? 'You dug all the way to the core!' : `Your groundhog reached the ${layerAt(Math.max(1, total)).name}`;
  $("#grid").innerHTML = (kind !== 'endless' ? res : res.slice(-20)).map(r =>
    `<span class="t${tier(r.m).level}" style="height:${6 + r.m / 22}px" title="${r.m} m"></span>`).join('');
  const shown = kind !== 'endless' ? res : [...res].sort((a, b) => b.m - a.m).slice(0, 7); // endless: deepest 7
  $('#recap').innerHTML = shown.map(r =>
    `<li><span>${esc(r.q)}</span><b>${r.a ? esc(r.a) : '—'}</b><em class="t${tier(r.m).level}">${r.m} m</em></li>`).join('');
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
  if (done) { resetWorld(done.total, true); showEnd(done.total, done.results, 'daily'); return; }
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
  mouse: { rarity: 'common', blurb: 'Squeak. Definitely a mouse. A big, round mouse.' },
  cat: { rarity: 'common', blurb: 'Just a house cat. Ignore the burrowing.' },
  bunny: { rarity: 'uncommon', blurb: 'Hops? Sure. Digs? Suspiciously well.' },
  raccoon: { rarity: 'rare', blurb: 'A masked bandit. A very real raccoon.' },
  beaver: { rarity: 'epic', blurb: 'Same teeth. Nobody will notice.' },
  penguin: { rarity: 'common', blurb: "Can't fly. Can dig. Totally normal penguin." },
  husky: { rarity: 'uncommon', blurb: 'A good dog. A very good, very round dog.' },
  polar: { rarity: 'uncommon', blurb: 'Big, white, and definitely not a groundhog.' },
  arcticfox: { rarity: 'rare', blurb: 'Blends into the snow. Mostly.' },
  snowyhusky: { rarity: 'epic', blurb: 'The rare snowy husky. Frosty ears, warm heart.' },
  leopard: { rarity: 'epic', blurb: 'A fearsome snow leopard. That happens to burrow.' },
  fox: { rarity: 'uncommon', blurb: 'A sly red fox. Please ignore the teeth.' },
  redpanda: { rarity: 'rare', blurb: 'The fluffiest disguise in the forest.' },
  dragon: { rarity: 'epic', blurb: 'Breathes fire. Allegedly.' },
  unicorn: { rarity: 'epic', blurb: 'Magical. Sparkly. Has buck teeth.' },
  golden: { rarity: 'legendary', blurb: 'A solid gold groundhog suit. Blinding.' },
  hamster: { rarity: 'uncommon', blurb: 'Cheeks full of snacks. Burrow Pass, day 2.' },
  frog: { rarity: 'rare', blurb: 'Ribbit. Burrow Pass, day 5.' },
  koala: { rarity: 'epic', blurb: 'Sleepy, fuzzy, loyal. Burrow Pass, day 10.' },
  royal: { rarity: 'legendary', blurb: 'King of the burrow. Burrow Pass, day 30.' },
};
const costumeName = id => (id === 'groundhog' ? 'Just a groundhog' : COSTUME_ART[id].name);
const BOXES = [
  { id: 'backyard', name: 'Backyard Box', cost: 25, color: '#86c95f', dark: '#4e7f35', items: ['mouse', 'cat', 'bunny', 'raccoon', 'beaver'] },
  { id: 'snowy', name: 'Snowy Box', cost: 40, color: '#8fd0f0', dark: '#4f8fb0', items: ['penguin', 'husky', 'polar', 'arcticfox', 'snowyhusky', 'leopard'] },
  { id: 'wild', name: 'Wild Box', cost: 75, color: '#c99af5', dark: '#7d4fc0', items: ['fox', 'redpanda', 'dragon', 'unicorn', 'golden'] },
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
  if (locked) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#5a4433'; x.fillRect(0, 0, c.width, c.height); }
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
const RANK = Object.keys(RARITY); // common .. legendary
const RARITY_NAME = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
function renderLocker() {
  const ids = Object.keys(COSTUMES).sort((a, b) => (a === 'groundhog' ? -1 : b === 'groundhog' ? 1 : RANK.indexOf(COSTUMES[a].rarity) - RANK.indexOf(COSTUMES[b].rarity)));
  const owns = id => id === 'groundhog' || store.locker[id];
  $('#locker-count').textContent = `${ids.filter(owns).length} / ${ids.length} found`;
  $('#locker-grid').innerHTML = ids.map(id => {
    const own = owns(id), rr = COSTUMES[id].rarity, where = BOXES.find(b => b.items.includes(id))?.name || 'Burrow Pass';
    return `<button type="button" data-wear="${id}" class="${world.skin === id ? 'on' : ''}${own ? '' : ' locked'}" style="--r:${RARITY[rr].color}" ${own ? '' : 'disabled'}
      title="${own ? esc(COSTUMES[id].blurb) : `Find it in the ${where}`}"><canvas data-c="${id}"></canvas><span>${esc(costumeName(id))}</span><em>${RARITY_NAME[rr]}</em>${store.locker[id] > 1 ? `<small>x${store.locker[id]}</small>` : ''}</button>`;
  }).join('');
  document.querySelectorAll('#locker-grid canvas').forEach(c => paintCostume(c, c.dataset.c, !owns(c.dataset.c)));
}
function wear(id) {
  world.skin = store.skin = id; save();
  world.boop = 1;
  partyMe({});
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

// ---------- packs: 7 prompts from one topic, no repeats until the pack runs dry ----------
store.seen ||= {};
function packPrompts(id) {
  const all = PACKS[id].prompts;
  let seen = store.seen[id] || [], pool = shuffled(all.length, seed()).filter(i => !seen.includes(i));
  if (pool.length < PER_DAY) { // pack used up: finish the leftovers, then start a fresh cycle
    pool = [...pool, ...shuffled(all.length, seed()).filter(i => !pool.includes(i))];
    seen = [];
  }
  const pick = pool.slice(0, PER_DAY);
  store.seen[id] = [...seen, ...pick];
  save();
  return pick.map(i => all[i]);
}
function startPack(id) { pack = id; startDig('pack', packPrompts(id)); }
function renderPacks() {
  $('#pack-grid').innerHTML = Object.entries(PACKS).map(([id, p]) => {
    const n = (store.seen[id] || []).length;
    return `<button type="button" data-pack="${id}" style="--box:${p.color}"><b>${esc(p.name)}</b><small>${n} / ${p.prompts.length} seen</small><i style="width:${(n / p.prompts.length) * 100}%"></i></button>`;
  }).join('');
}
$('#pack-grid').addEventListener('click', e => { const b = e.target.closest('[data-pack]'); if (b) startPack(b.dataset.pack); });

// ---------- Burrow Pass: rewards for your best daily streak ----------
const PASS = [
  { day: 1, coins: 20 }, { day: 2, skin: 'hamster' }, { day: 3, coins: 40 }, { day: 5, skin: 'frog' },
  { day: 7, coins: 75 }, { day: 10, skin: 'koala' }, { day: 14, coins: 120 }, { day: 30, skin: 'royal' },
];
store.claimed ||= [];
store.bestStreak = Math.max(store.bestStreak || 0, stats().streak);
function renderPass() {
  const best = store.bestStreak, now = stats().streak;
  $('#pass-streak').textContent = now;
  $('#pass-fill').style.width = `${Math.min(1, best / 30) * 100}%`;
  $('#pass-list').innerHTML = PASS.map(p => {
    const got = store.claimed.includes(p.day), open = best >= p.day;
    const r = p.skin ? RARITY[COSTUMES[p.skin].rarity].color : 'var(--gold)';
    return `<div class="tier${got ? ' got' : ''}" style="--r:${r}"><span class="day">Day ${p.day}</span><canvas data-pass="${p.day}"></canvas>
      <b>${p.skin ? esc(COSTUME_ART[p.skin].name) : `${p.coins} coins`}</b>
      <button class="btn ${open && !got ? 'primary' : 'ghost'}" data-claim="${p.day}" type="button" ${open && !got ? '' : 'disabled'}>${got ? 'Claimed' : open ? 'Claim' : `${p.day - best} more day${p.day - best > 1 ? 's' : ''}`}</button></div>`;
  }).join('');
  document.querySelectorAll('#pass-list canvas').forEach(c => {
    const p = PASS.find(x => x.day === +c.dataset.pass);
    if (p.skin) paintCostume(c, p.skin, !store.locker[p.skin]);
    else { const i = IMG.coin; c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); }
  });
}
$('#pass-list').addEventListener('click', e => {
  const day = +e.target.dataset.claim, p = PASS.find(x => x.day === day);
  if (!p || store.claimed.includes(day) || store.bestStreak < day) return;
  store.claimed.push(day);
  if (p.coins) { store.coins += p.coins; toast(`+${p.coins} coins!`); }
  else { store.locker[p.skin] = 1; wear(p.skin); }
  save(); renderPass();
});

// ---------- party: play the same prompts with friends, live ----------
// Peer to peer (WebRTC). PeerJS's free public server only introduces the players; the host relays scores.
const party = { peer: null, host: false, code: '', conns: [], hostConn: null, members: [], me: null };
store.name ||= 'Groundhog';
$('#party-name').value = store.name;
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} .'_-]/gu, '').trim().slice(0, 14) || 'Groundhog';
const okSkin = k => (COSTUME_ART[k] ? k : 'groundhog');
let peerLib;
const loadPeer = () => (peerLib ||= new Promise((ok, no) => {
  const sc = document.createElement('script');
  sc.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  sc.onload = () => ok(window.Peer); sc.onerror = () => { peerLib = null; no(new Error('Could not reach the party server')); };
  document.head.appendChild(sc);
}));
const partyStatus = t => { $('#party-status').textContent = t; };
const myInfo = () => ({ name: store.name, skin: world.skin });

// what I tell the party about me (name, costume, score)
function partyMe(info) {
  if (!party.peer) return;
  if (party.host) { Object.assign(party.members.find(m => m.id === party.me) || {}, myInfo(), info); broadcast(); }
  else if (party.hostConn?.open) { party.mine = { ...party.mine, ...myInfo(), ...info }; party.hostConn.send({ t: 'me', ...party.mine }); }
}
function broadcast() {
  const msg = { t: 'party', code: party.code, members: party.members };
  party.conns.forEach(c => c.open && c.send(msg));
  renderParty();
}
// the host trusts nobody: every field from a guest is checked
function hostGot(conn, d) {
  if (!d || typeof d !== 'object' || d.t !== 'me') return;
  let m = party.members.find(x => x.id === conn.peer);
  if (!m) { if (party.members.length >= 8) return conn.close(); m = { id: conn.peer, total: 0, n: 0, done: false }; party.members.push(m); toast(`${cleanName(d.name)} joined!`); }
  Object.assign(m, { name: cleanName(d.name), skin: okSkin(d.skin) });
  if ('total' in d) Object.assign(m, { total: Math.max(0, Math.min(1e5, +d.total || 0)), n: Math.max(0, Math.min(99, +d.n || 0)), done: !!d.done });
  broadcast();
}
function guestGot(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'party' && Array.isArray(d.members)) {
    party.code = String(d.code).slice(0, 4);
    party.members = d.members.slice(0, 8).map(m => ({ id: String(m.id), name: cleanName(m.name), skin: okSkin(m.skin), total: +m.total || 0, n: +m.n || 0, done: !!m.done }));
    renderParty();
  }
  if (d.t === 'start' && Array.isArray(d.prompts) && d.prompts.length) {
    if (!$('#play').hidden) return toast('Your party started a dig. Finish this one, then catch the next!');
    $('#opening').hidden = true;
    startDig('party', d.prompts.slice(0, PER_DAY).map(q => String(q).slice(0, 80)), Math.max(8, Math.min(60, +d.time || 30)));
  }
}
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
async function createParty(tries = 3) {
  partyStatus('Making a party...');
  try {
    const Peer = await loadPeer();
    const code = Array.from({ length: 4 }, () => CODE_ABC[(Math.random() * CODE_ABC.length) | 0]).join('');
    const peer = new Peer('daily-digs-' + code);
    peer.on('open', id => {
      Object.assign(party, { peer, host: true, code, me: id, conns: [], members: [{ id, ...myInfo(), total: 0, n: 0, done: false }] });
      partyStatus('Tell your friends the code.'); broadcast();
    });
    peer.on('connection', conn => {
      party.conns.push(conn);
      conn.on('data', d => hostGot(conn, d));
      conn.on('close', () => { party.conns = party.conns.filter(c => c !== conn); party.members = party.members.filter(m => m.id !== conn.peer); broadcast(); });
    });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && tries > 0) { peer.destroy(); return createParty(tries - 1); }
      if (!party.peer) partyStatus(`Couldn't make a party (${e.type || e.message}).`);
    });
  } catch (e) { partyStatus(e.message); }
}
async function joinParty(code) {
  code = code.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) return partyStatus('Party codes are 4 letters.');
  partyStatus('Joining...');
  try {
    const Peer = await loadPeer(), peer = new Peer();
    peer.on('open', id => {
      const conn = peer.connect('daily-digs-' + code, { reliable: true });
      conn.on('open', () => {
        Object.assign(party, { peer, host: false, code, me: id, hostConn: conn, mine: {} });
        partyStatus(''); partyMe({});
      });
      conn.on('data', guestGot);
      conn.on('close', () => { if (party.peer === peer) { leaveParty(); toast('The party ended.'); } });
    });
    peer.on('error', e => { partyStatus(e.type === 'peer-unavailable' ? 'No party with that code.' : `Couldn't join (${e.type || e.message}).`); if (party.peer !== peer) peer.destroy(); });
  } catch (e) { partyStatus(e.message); }
}
function leaveParty() {
  const p = party.peer;
  Object.assign(party, { peer: null, host: false, code: '', conns: [], hostConn: null, members: [], me: null });
  p?.destroy();
  renderParty();
}
function startParty() {
  if (!party.host) return;
  const pick = $('#party-pick').value;
  const list = pick === 'mix' ? shuffled(PROMPTS.length, seed()).slice(0, PER_DAY).map(i => PROMPTS[i])
    : shuffled(PACKS[pick].prompts.length, seed()).slice(0, PER_DAY).map(i => PACKS[pick].prompts[i]);
  party.members.forEach(m => Object.assign(m, { total: 0, n: 0, done: false }));
  const time = DIFFS[store.diff].time;
  party.conns.forEach(c => c.open && c.send({ t: 'start', prompts: list, time }));
  startDig('party', list, time);
}
const sorted = () => [...party.members].sort((a, b) => b.total - a.total);
function renderBoard() {
  const html = sorted().map((m, i) => `<li class="${m.id === party.me ? 'me' : ''}"><span>${i + 1}. ${esc(m.name)}</span><b>${m.total.toLocaleString()} m</b><small>${m.done ? 'done' : `${m.n}/${PER_DAY}`}</small></li>`).join('');
  $('#party-board').innerHTML = $('#party-results').innerHTML = html;
}
function renderParty() {
  const inP = !!party.peer;
  $('#party-dot').hidden = !inP;
  $('#party-out').hidden = inP; $('#party-in').hidden = !inP;
  $('#party-code').innerHTML = inP ? `Code <b>${esc(party.code)}</b>` : '';
  $('#party-members').innerHTML = party.members.map(m =>
    `<li><canvas data-c="${m.skin}"></canvas><span>${esc(m.name)}${m.id === party.me ? ' (you)' : ''}${m.id === party.members[0]?.id ? ' · host' : ''}</span></li>`).join('');
  document.querySelectorAll('#party-members canvas').forEach(c => paintCostume(c, c.dataset.c));
  $('#party-pick-wrap').hidden = $('#party-start').hidden = !party.host;
  $('#party-wait').hidden = party.host;
  $('#party-start').textContent = `Start the party dig (${DIFFS[store.diff].name}, ${DIFFS[store.diff].time}s)`;
  world.crew = party.members.filter(m => m.id !== party.me).map(m => m.skin).slice(0, 6);
  renderBoard();
}
$('#party-pick').innerHTML = `<option value="mix">Mixed bag</option>` + Object.entries(PACKS).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('');
$('#party-name').addEventListener('change', () => { store.name = cleanName($('#party-name').value); $('#party-name').value = store.name; save(); });
$('#party-create').addEventListener('click', () => createParty());
$('#party-join').addEventListener('submit', e => { e.preventDefault(); joinParty($('#party-code-in').value); });
$('#party-start').addEventListener('click', startParty);
$('#party-leave').addEventListener('click', () => { leaveParty(); partyStatus('You left the party.'); });

// ---------- tabs ----------
const TABS = {
  home, packs: () => { renderPacks(); show('packs'); }, party: () => { renderParty(); show('party'); },
  locker: () => { renderLocker(); show('locker'); }, shop: () => { renderShop(); show('shop'); }, pass: () => { renderPass(); show('pass'); },
};
const openTab = id => TABS[id]();
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) openTab(b.dataset.tab); });

function renderDiff() {
  $('#diff').innerHTML = Object.entries(DIFFS).map(([id, d]) =>
    `<button type="button" data-diff="${id}" class="${store.diff === id ? 'on' : ''}" aria-pressed="${store.diff === id}"><b>${d.name}</b><small>${d.time}s${d.mult > 1 ? ` · ${d.mult}x` : ''}</small></button>`).join('');
  $('#time').textContent = DIFFS[store.diff].time;
}
$('#diff').addEventListener('click', e => { const b = e.target.closest('[data-diff]'); if (b) { store.diff = b.dataset.diff; save(); renderDiff(); } });
renderDiff();
$('#start-daily').addEventListener('click', () => startDig('daily'));
$('#start-practice').addEventListener('click', () => startDig('endless'));
$('#home-btn').addEventListener('click', home);

// ---------- admin sandbox: free coins, every costume, full pass, replay the daily ----------
if (ADMIN) {
  if (!store.admin) { store.admin = 1; store.coins = 99999; save(); }
  const panel = document.createElement('details');
  panel.id = 'admin';
  panel.innerHTML = `<summary>Admin sandbox</summary><p>Separate save. Your real progress is untouched.</p>
    <button type="button" data-a="coins">+10,000 coins</button><button type="button" data-a="all">Unlock every costume</button>
    <button type="button" data-a="none">Empty the locker</button><button type="button" data-a="pass">Pass: 30-day streak</button>
    <button type="button" data-a="replay">Replay today's dig</button><button type="button" data-a="wipe">Wipe sandbox</button>`;
  document.body.appendChild(panel);
  const ACT = {
    coins: () => { store.coins += 10000; },
    all: () => { Object.keys(COSTUMES).forEach(id => { if (id !== 'groundhog') store.locker[id] ||= 1; }); },
    none: () => { store.locker = {}; world.skin = store.skin = 'groundhog'; },
    pass: () => { store.bestStreak = 30; store.claimed = []; },
    replay: () => { delete store.days[TODAY]; },
  };
  panel.addEventListener('click', e => {
    const a = e.target.dataset.a;
    if (a === 'wipe') { localStorage.removeItem(SKEY); return location.reload(); }
    if (!ACT[a]) return;
    ACT[a](); save();
    toast(e.target.textContent);
    if (document.body.dataset.view !== 'play') openTab(a === 'replay' ? 'home' : document.querySelector('#tabs .on')?.dataset.tab || 'home');
  });
}

home();
