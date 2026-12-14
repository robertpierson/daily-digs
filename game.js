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
const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch {} window.onSave?.(); }; // account.js syncs it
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

const SECTIONS = ['home', 'packs', 'party', 'locker', 'pass', 'friends', 'account', 'play', 'end'];
function show(id) {
  SECTIONS.forEach(s => { $('#' + s).hidden = s !== id; });
  $('#tabs').hidden = id === 'play';
  // phones: menu pages sit up top with the groundhog below; play keeps the card at the bottom
  world.view = document.body.dataset.view = id === 'play' ? 'play' : ['packs', 'party', 'locker', 'pass', 'friends', 'account'].includes(id) ? 'top' : 'lobby';
  const tab = id === 'end' ? 'home' : id;
  toSurface(); layoutLane(); renderMap();
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}
$('#daynum').textContent = `#${DAY}`;
$('#howto').open = innerWidth >= 900; // phones: folded so the groundhog shows

let mode, qs, pack, idx, results, depth, used, lastTick, raf, locked, judging, shovels;
const SHOVELS = 3; // endless mode: run out of time this many times and the dig is over
const input = $('#answer');

// The AI on the owner's PC is the only judge. No AI, no digging: every way to start a game is hidden (body.ai-off) and
// the menu says why. It's checked again every 15 s, so play opens by itself when the PC is back.
let aiTimer = 0;
function setAI(state) { // 'on', 'wait' (checking or loading), 'off'
  document.body.classList.toggle('ai-off', state !== 'on');
  const t = state === 'on' ? '' : state === 'wait' ? 'Waking up the AI judge. This can take half a minute...'
    : "The AI judge is offline, so digging is closed right now. This page opens it again by itself when it's back.";
  document.querySelectorAll('.ai-note').forEach(n => { n.textContent = t; n.hidden = !t; });
}
function wakeJudge() {
  clearTimeout(aiTimer);
  if (!judgeBackend || Date.now() - judgeAt > 20 * 60e3) setAI('wait');
  return loadJudge().then(() => {
    setAI('on');
    if (!store.days[TODAY]) topList(dailyQs()[0]); // the survey for the first prompt is ready before you start
    return true;
  }, () => { setAI('off'); aiTimer = setTimeout(wakeJudge, 15e3); return false; });
}
const seed = () => (Math.random() * 1e9) | 0;
// prompts: daily = same 7 for everyone, endless = whole pool shuffled, pack/party = 7 given
// hand-picked daily prompts for a date, by slot (0-6); everything else stays the usual pick
const DAILY_SWAPS = { '2026-12-09': { 3: 'Name a professional athlete' } };
const dailyQs = () => dailyIndices(DAY, PROMPTS.length).map((i, k) => DAILY_SWAPS[TODAY]?.[k] || PROMPTS[i]);
async function startDig(m, list, partyTime) {
  if (!(await wakeJudge())) return toast('The AI judge is offline. Digging is closed until it is back.');
  mode = m;
  TIME = partyTime || DIFFS[store.diff].time;
  qs = m === 'daily' ? dailyQs()
    : m === 'endless' ? endlessPool() : list;
  idx = 0; results = []; depth = 0; shovels = SHOVELS;
  $('#party-board').hidden = m !== 'party';
  if (m === 'party') { partyMe({ total: 0, n: 0, done: false }); renderBoard(); }
  resetWorld(0, true);
  show('play');
  nextPrompt();
}
// endless: prompts you haven't seen lately come first; the home PC swaps in brand-new ones as you go
const endlessPool = () => {
  const seen = new Set(store.seenEndless || []), all = shuffled(PROMPTS.length, seed()).map(i => PROMPTS[i]);
  return [...all.filter(p => !seen.has(p)), ...all.filter(p => seen.has(p))];
};
function endlessNext(q) {
  store.seenEndless = [...(store.seenEndless || []).filter(x => x !== q), q].slice(-150); save();
  const at = idx + 1;
  inventPrompt(store.seenEndless).then(p => { if (p && mode === 'endless' && idx < at && at < qs.length) qs[at] = p; });
}
const lastPrompt = () => (mode === 'endless' ? shovels <= 0 : idx >= qs.length - 1);
const curQ = () => qs[idx % qs.length];

function nextPrompt() {
  const q = curQ();
  $('#qnum').textContent = mode === 'endless' ? `Endless · Prompt ${idx + 1} · Shovels left: ${shovels}`
    : `${mode === 'pack' ? PACKS[pack].name + ' · ' : mode === 'party' ? 'Party · ' : ''}Prompt ${idx + 1} of ${qs.length}`;
  $('#question').textContent = q;
  if (mode === 'endless') endlessNext(q);
  topList(q); // usually ready already: the last reveal asked for it
  $('#answer-form').hidden = false; $('#reveal').hidden = true;
  input.value = ''; input.disabled = false; feedback('');
  input.focus();
  used = 0; lastTick = performance.now(); locked = false; judging = paused = false;
  tick();
}

// The clock counts frames, not wall time: a frame can add at most 0.25 s, so a laggy device that freezes for
// a few seconds doesn't lose that time. It keeps running while the AI judges, so junk answers never buy thinking time;
// an answer sent before the bell still counts. Only an AI outage stops it. Time spent in another tab still counts.
let hiddenAt = 0, paused = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = performance.now();
  else if (hiddenAt && !paused) { used += (performance.now() - hiddenAt) / 1000; hiddenAt = 0; lastTick = performance.now(); }
});
function tick() {
  if (locked) return;
  const now = performance.now();
  if (!paused) used += Math.min(0.25, Math.max(0, now - lastTick) / 1000);
  lastTick = now;
  const left = Math.max(0, TIME - used);
  $('#bar').style.width = `${(left / TIME) * 100}%`;
  $('#bar').classList.toggle('low', left < 5);
  $('#time').textContent = Math.ceil(left);
  if (left <= 0 && !judging) return finish(null); // judging: sent in time, so the verdict decides
  raf = requestAnimationFrame(tick);
}

function feedback(msg) { $('#feedback').textContent = msg; }
// "Wrong call?": sends the judge's call to the owner's admin app (account.js does the sending)
function wrongBtn(el, q, a, ok, why) {
  if (!window.reportCall || !a) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'linkbtn wrong'; b.textContent = 'Wrong call?';
  b.onclick = () => { window.reportCall(q, a, ok, why); b.replaceWith(' Thanks, reported.'); $('#answer').focus(); };
  el.append(' ', b);
}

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
  $('#judging').hidden = false;
  const q = curQ(), n = idx, at = used, gone = () => locked || mode !== m || idx !== n || qs[idx] !== q, m = mode;
  let r = null;
  while (!r) try { r = await judge(q, typed); } catch (err) { // the AI dropped out: stop the clock, give the time back, ask again once it's up
    if (gone()) break;
    paused = true; used = at; $('#judging').hidden = true;
    feedback('The AI judge went offline. Your dig is paused and your answer is saved.');
    while (!gone() && !(await wakeJudge())) await new Promise(f => setTimeout(f, 5000));
    if (gone()) break;
    feedback(''); $('#judging').hidden = false;
  }
  if (gone()) return;
  judging = paused = false; $('#judging').hidden = true;
  input.disabled = false; input.focus();
  if (!r.valid) {
    if (used >= TIME) return finish(null); // the clock ran out while it was judged
    feedback(r.why ? `Nope: ${r.why}. Try another!` : "The groundhog doesn't buy that one. Try another!");
    wrongBtn($('#feedback'), q, typed, false, r.why);
    input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
    input.select();
    return;
  }
  finish(r, typed);
});

function finish(r, typed) {
  locked = true; cancelAnimationFrame(raf);
  input.disabled = true;
  if (mode !== 'endless' && qs[idx + 1]) topList(qs[idx + 1]); // survey the next prompt while you read the result
  const q = curQ();
  const m = r ? meters(r.rarity, r.answer) : 0;
  if (!r && mode === 'endless') shovels--;
  results.push({ q, a: r ? r.answer : null, m });
  depth += m; digTo(depth);
  if (mode === 'party') partyMe({ total: depth, n: results.length });

  const t = tier(m);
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
  if (mode === 'daily') window.postDaily?.();
  if (mode === 'party') partyMe({ total, n: results.length, done: true });
  const half = mode !== 'daily' ? ', half pay outside the daily' : '';
  $('#earned').textContent = `+${earned} coins! You have ${store.coins}. Depth bonus: +${depthBonus(results)} for ${total.toLocaleString()} m (1 per ${DEPTH_STEP} m)${half}.`;
}

let endKind = 'daily';
function showEnd(total, res, kind) {
  const daily = kind === 'daily';
  show('end'); endKind = kind;
  $('#burrow-up').hidden = !world.started || world.shown < 1; // only when you're down a hole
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
  $('#recap').querySelectorAll('li').forEach((li, i) => wrongBtn(li.querySelector('span'), shown[i].q, shown[i].a, true, null));
  $('#share').hidden = !daily;
  $('#end-rank').hidden = true; if (daily) window.endRank?.();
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
  if (done && !done.up) { resetWorld(done.total, true); showEnd(done.total, done.results, 'daily'); return; }
  if (world.started) resetWorld(0, false);
  show('home');
  // daily done and back on the surface: the start button shows today's results instead
  $('#start-daily').classList.toggle('done', !!done);
  $('#start-daily').textContent = done ? `Today's dig: ${done.total.toLocaleString()} m. See results` : "Start today's dig";
  renderStats($('#stats'));
}

wakeJudge();

// ---------- coins, boxes, locker ----------
// Coins per answer by rank (Not a scratch .. One in a groundhogillion). Endless pays half.
const COIN_TIER = [0, 1, 3, 6, 10, 15];
// plus a depth bonus: 1 coin for every 150 m you dug in total, so deeper runs always pay more
const DEPTH_STEP = 150;
const depthBonus = res => Math.floor(res.reduce((s, r) => s + r.m, 0) / DEPTH_STEP);
const coinsFor = (res, daily) => { const c = res.reduce((s, r) => s + COIN_TIER[tier(r.m).level], 0) + depthBonus(res); return daily ? c : Math.floor(c / 2); };
const RARITY = {
  // sell: what a spare sells for in the Locker, always well under a box price
  common: { w: 50, color: '#d9d2c3', sell: 4 }, uncommon: { w: 28, color: '#7fd67f', sell: 8 },
  rare: { w: 14, color: '#6ab7ff', sell: 15 }, epic: { w: 6, color: '#c99af5', sell: 30 },
  legendary: { w: 1, color: '#ffd36b', sell: 60 },
  mythic: { w: 0, color: '#ff5ad1', sell: 150 }, // fixed 0.5% per box, see odds()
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
  moonbunny: { rarity: 'mythic', blurb: 'Hopped down from the moon. Still digs.' },
  yeti: { rarity: 'mythic', blurb: 'Nobody has a clear photo. Now you know why.' },
  galaxy: { rarity: 'mythic', blurb: 'Made of stars. And buck teeth.' },
  hamster: { rarity: 'uncommon', blurb: 'Cheeks full of snacks. Burrow Pass, day 2.' },
  frog: { rarity: 'rare', blurb: 'Ribbit. Burrow Pass, day 5.' },
  koala: { rarity: 'epic', blurb: 'Sleepy, fuzzy, loyal. Burrow Pass, day 10.' },
  royal: { rarity: 'legendary', blurb: 'King of the burrow. Burrow Pass, day 30.' },
};
const costumeName = id => (id === 'groundhog' ? 'Just a groundhog' : COSTUME_ART[id].name);
const BOXES = [
  { id: 'backyard', name: 'Backyard Box', cost: 25, color: '#86c95f', dark: '#4e7f35', items: ['mouse', 'cat', 'bunny', 'raccoon', 'beaver', 'moonbunny'] },
  { id: 'snowy', name: 'Snowy Box', cost: 40, color: '#8fd0f0', dark: '#4f8fb0', items: ['penguin', 'husky', 'polar', 'arcticfox', 'snowyhusky', 'leopard', 'yeti'] },
  { id: 'wild', name: 'Wild Box', cost: 75, color: '#c99af5', dark: '#7d4fc0', items: ['fox', 'redpanda', 'dragon', 'unicorn', 'golden', 'galaxy'] },
];
// mythics are a flat 0.5% each; everything else shares the rest by rarity weight
const MYTHIC_P = 0.005;
const odds = box => {
  const myth = id => COSTUMES[id].rarity === 'mythic', rest = 1 - MYTHIC_P * box.items.filter(myth).length;
  const t = box.items.reduce((s, id) => s + RARITY[COSTUMES[id].rarity].w, 0);
  const base = box.items.map(id => [id, myth(id) ? MYTHIC_P : rest * RARITY[COSTUMES[id].rarity].w / t]);
  if (!lucky()) return base;
  // admin luck boost: legendary and mythic 20x, everything else shrinks to make room
  const top = id => ['legendary', 'mythic'].includes(COSTUMES[id].rarity);
  const topP = Math.min(0.9, base.reduce((s, [id, p]) => s + (top(id) ? p * LUCK : 0), 0)), k = topP / (base.reduce((s, [id, p]) => s + (top(id) ? p : 0), 0) || 1);
  const restP = base.reduce((s, [id, p]) => s + (top(id) ? 0 : p), 0);
  return base.map(([id, p]) => [id, top(id) ? p * k : p * (1 - topP) / restP]);
};
const LUCK = 20;
const lucky = () => ADMIN && store.luckUntil > Date.now();

// saves from before boxes: carrots become coins, the old worm suit is refunded, the leopard is kept
if (store.coins == null) {
  store.coins = (store.carrots ?? Object.values(store.days).reduce((s, d) => s + coinsFor(d.results, true), 0))
    + ((store.owned || []).includes('worm') ? 25 : 0);
  store.locker = (store.owned || []).includes('leopard') ? { leopard: 1 } : {};
  delete store.carrots; delete store.owned;
  save();
}
store.locker ||= {};
// spares used to sell themselves on the spot, but the count kept going up: reset so they can't be sold twice
if (!store.spares) { for (const k in store.locker) store.locker[k] = Math.min(1, store.locker[k]); store.spares = 1; save(); }
world.skin = COSTUME_ART[store.skin] ? store.skin : 'groundhog';

// draw a costume into a canvas sized to fit it (silhouette for ones you don't have yet)
function paintCostume(c, id, locked) {
  const img = skinImgs(id).sit;
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  if (locked) { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#5a4433'; x.fillRect(0, 0, c.width, c.height); }
}
// ---------- chests: lid and body drawn apart so the lid can fly off ----------
const CHEST = {
  backyard: { wood: '#9a5a2e', hi: '#c47c44', lo: '#6b3a1c', band: '#6c7078', bandHi: '#a9afb8', lock: '#ffd36b' },
  snowy: { wood: '#4f8fb0', hi: '#8fd0f0', lo: '#2f5f80', band: '#cfe6f2', bandHi: '#ffffff', lock: '#8fd0f0' },
  wild: { wood: '#6a3fa0', hi: '#9a6ad0', lo: '#432470', band: '#d89a26', bandHi: '#ffd36b', lock: '#ff5ab4' },
};
const CW = 30, LID_H = 15, LID_BASE = 12; // lid canvas is 15 tall; the body sits under its row 12
function chestParts(id) {
  const t = CHEST[id], K = '#2a1a0c';
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw((px, py, pw, ph, col) => { x.fillStyle = col; x.fillRect(px, py, pw, ph); }); return c; };
  const lid = mk(CW, LID_H, r => {
    r(3, 2, 24, 1, K); r(1, 3, 28, 9, K);                    // outline, rounded top
    r(3, 3, 24, 1, t.hi); r(2, 4, 26, 7, t.wood); r(2, 4, 26, 1, t.hi); r(2, 10, 26, 1, t.lo);
    r(2, 7, 26, 1, t.lo);                                     // plank seam
    for (const bx of [6, 22]) { r(bx, 3, 2, 8, t.band); r(bx, 3, 1, 8, t.bandHi); }
    r(13, 9, 4, 3, K); r(14, 9, 2, 2, t.lock);                // clasp
    if (id === 'backyard') { // moss and a sprout
      [[3, 2], [4, 1], [5, 2], [9, 2], [18, 2], [19, 1], [24, 2], [25, 2]].forEach(([a, b]) => r(a, b, 1, 1, '#5fae3a'));
      r(14, 0, 1, 2, '#3e7d26'); r(13, 0, 1, 1, '#8fd05f'); r(15, 1, 1, 1, '#8fd05f');
    }
    if (id === 'snowy') { // snow cap and icicles
      r(3, 1, 24, 2, '#ffffff'); r(2, 2, 26, 2, '#ffffff'); r(5, 0, 8, 1, '#ffffff'); r(17, 0, 7, 1, '#ffffff');
      [[4, 2], [9, 3], [19, 2], [25, 3]].forEach(([a, n]) => r(a, 12, 1, n, '#dff4ff'));
      r(14, 5, 2, 1, '#ffffff'); r(14, 4, 1, 1, '#ffffff'); r(15, 6, 1, 1, '#ffffff');
    }
    if (id === 'wild') { // gem and sparkles
      r(13, 4, 4, 3, K); r(14, 4, 2, 2, '#ff5ab4'); r(14, 4, 1, 1, '#ffc2e6'); r(14, 6, 2, 1, '#b8307a');
      [[3, 1], [26, 0], [10, 0]].forEach(([a, b]) => { r(a, b + 1, 3, 1, '#fff2b0'); r(a + 1, b, 1, 3, '#fff2b0'); });
    }
  });
  const body = mk(CW, 14, r => {
    r(1, 0, 28, 14, K);
    r(2, 0, 26, 13, t.wood); r(2, 0, 26, 1, t.lo); r(2, 1, 26, 1, t.hi); r(2, 12, 26, 1, t.lo);
    r(2, 6, 26, 1, t.lo);
    for (const bx of [6, 22]) { r(bx, 0, 2, 13, t.band); r(bx, 0, 1, 13, t.bandHi); }
    r(12, 1, 6, 6, K); r(13, 1, 4, 5, t.band); r(13, 1, 4, 1, t.bandHi); r(14, 3, 2, 2, K); // lock plate
    if (id === 'backyard') { r(2, 11, 3, 2, '#5fae3a'); r(25, 10, 3, 3, '#5fae3a'); r(26, 10, 1, 1, '#8fd05f'); }
    if (id === 'snowy') { r(2, 12, 26, 1, '#dff4ff'); r(9, 4, 1, 1, '#ffffff'); r(20, 9, 1, 1, '#ffffff'); }
    if (id === 'wild') { r(2, 12, 26, 1, t.band); r(10, 9, 1, 1, '#fff2b0'); r(19, 3, 1, 1, '#fff2b0'); }
  });
  return { lid, body };
}
const chestCache = {};
const chestOf = id => (chestCache[id] ||= chestParts(id));
function boxArt(c, box) { // closed chest, for the locker
  const { lid, body } = chestOf(box.id);
  c.width = CW; c.height = LID_BASE + body.height;
  const x = c.getContext('2d'); x.drawImage(body, 0, LID_BASE); x.drawImage(lid, 0, 0);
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
const RARITY_NAME = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mythic: 'Mythic' };
// spares = every copy past the first (Blooket style: sell for part of what a box costs)
const spareCount = () => Object.values(store.locker).reduce((t, n) => t + Math.max(0, n - 1), 0);
const spareValue = () => Object.entries(store.locker).reduce((t, [id, n]) => t + Math.max(0, n - 1) * RARITY[COSTUMES[id].rarity].sell, 0);
function sellSpares() {
  const v = spareValue(); if (!v) return;
  store.coins += v;
  for (const k in store.locker) store.locker[k] = Math.min(1, store.locker[k]);
  save(); renderLocker(); toast(`+${v} coins!`);
}
function renderLocker() {
  renderShop(); // the boxes sit at the top of the locker
  const ids = Object.keys(COSTUMES).sort((a, b) => (a === 'groundhog' ? -1 : b === 'groundhog' ? 1 : RANK.indexOf(COSTUMES[a].rarity) - RANK.indexOf(COSTUMES[b].rarity)));
  const owns = id => id === 'groundhog' || store.locker[id];
  $('#locker-count').textContent = `${ids.filter(owns).length} / ${ids.length} found`;
  window.renderAcctNote?.();
  const n = spareCount(), v = spareValue();
  $('#sell-spares').hidden = !n;
  $('#sell-spares').textContent = `Sell ${n} spare${n > 1 ? 's' : ''} for ${v} coins`;
  $('#locker-grid').innerHTML = ids.map(id => {
    const own = owns(id), rr = COSTUMES[id].rarity, where = BOXES.find(b => b.items.includes(id))?.name || 'Burrow Pass';
    return `<button type="button" data-wear="${id}" class="${world.skin === id ? 'on' : ''}${own ? '' : ' locked'}" style="--r:${RARITY[rr].color}" ${own ? '' : 'disabled'}
      title="${own ? esc(COSTUMES[id].blurb) : `Find it in the ${where}`}"><canvas data-c="${id}"></canvas><span>${esc(costumeName(id))}</span><em>${RARITY_NAME[rr]}</em>${store.locker[id] > 1 ? `<small>x${store.locker[id]}</small>` : ''}</button>`;
  }).join('');
  document.querySelectorAll('#locker-grid canvas').forEach(c => paintCostume(c, c.dataset.c, !owns(c.dataset.c)));
}
function wear(id) {
  world.skin = store.skin = id; save();
  poke();
  partyMe({});
  toast(id === 'groundhog' ? 'Back to being a groundhog.' : `Now a totally real ${costumeName(id).toLowerCase()}.`);
}
$('#sell-spares').addEventListener('click', sellSpares);
$('#locker-grid').addEventListener('click', e => { const b = e.target.closest('[data-wear]'); if (b && !b.disabled) { wear(b.dataset.wear); renderLocker(); } });

let prize = null, lastBox = null;
$('#boxes').addEventListener('click', e => openBox(BOXES.find(b => b.id === e.target.dataset.open)));
// "Open another" right from the reveal, so you can chain boxes (tap the chest to skip the rattle)
$('#open-again').addEventListener('click', () => openBox(lastBox));
function openBox(box) {
  if (!box || store.coins < box.cost) return;
  lastBox = box;
  store.coins -= box.cost;
  let roll = Math.random();
  prize = odds(box).find(([, p]) => (roll -= p) < 0)?.[0] || box.items[0];
  const r = RARITY[COSTUMES[prize].rarity], dupe = !!store.locker[prize];
  store.locker[prize] = (store.locker[prize] || 0) + 1;
  save(); renderLocker();
  const o = $('#opening');
  o.hidden = false; o.querySelector('.open-card').style.setProperty('--r', r.color);
  // text goes in now (hidden) so the card doesn't jump when it shows
  const card = o.querySelector('.open-card');
  card.classList.add('wait'); card.classList.remove('shown');
  $('#open-rarity').textContent = RARITY_NAME[COSTUMES[prize].rarity].toUpperCase();
  $('#open-rarity').style.color = r.color;
  $('#open-name').textContent = costumeName(prize);
  $('#open-note').textContent = dupe ? `A spare! You have ${store.locker[prize]}. Sell spares in the Locker for ${r.sell} coins each.` : COSTUMES[prize].blurb;
  $('#open-wear').hidden = world.skin === prize;
  const again = $('#open-again');
  again.textContent = store.coins >= box.cost ? `Open another (${box.cost} coins)` : `Not enough coins for another (${box.cost})`;
  again.disabled = store.coins < box.cost;
  playOpening(box, prize, () => {
    card.classList.remove('wait'); card.classList.add('shown');
    (again.disabled ? $('#open-ok') : again).focus();
  });
}

// The show: the chest drops in and rattles harder and harder while light leaks out of the lid
// (white at first, then the prize's rarity color: a tell), the lid blows off, the costume pops out.
// Epic and up take over the whole screen: it goes dark, pulses, thumps (legendary, mythic), then a
// flash, shockwaves, screen-wide rays and confetti, and the rarity slams in. Tapping skips only common to rare.
const ST_W = 88, ST_H = 104, Z = 2; // stage pixels; the chest is drawn 2x
const RATTLE = [0.45, 0.58, 0.71, 1.2, 2, 3]; // seconds per rarity, common .. mythic
let openRaf;
function playOpening(box, id, done) {
  const c = $('#open-stage'), x = c.getContext('2d'), { lid, body } = chestOf(box.id);
  const rr = COSTUMES[id].rarity, col = RARITY[rr].color, lvl = RANK.indexOf(rr), img = skinImgs(id).sit;
  const DROP = 0.18, POP = DROP + RATTLE[lvl], cx = ST_W / 2, bodyY = ST_H - 4 - body.height * Z;
  const parts = [], still = SCENE_REDUCED, big = lvl >= 3 && !still;
  let t0 = performance.now() - (still ? (POP + 1) * 1000 : 0), last = performance.now(), landed = still, lidS = null, flash = 0, revealed = false;
  // full-screen layer (3 css px per pixel)
  const fx = $('#open-fx'), fc = fx.getContext('2d'), card = $('.open-card'), banner = $('#open-banner');
  const FW = Math.ceil(innerWidth / 3), FH = Math.ceil(innerHeight / 3);
  fx.width = FW; fx.height = FH; fx.hidden = !big; card.style.transform = '';
  $('#opening').classList.toggle('big', big); // room for the banner
  banner.className = ''; banner.textContent = `${RARITY_NAME[rr].toUpperCase()}!`; banner.style.color = col;
  const fxParts = [], rings = [], beats = lvl === 5 ? [0.3, 0.55, 0.75, 0.9] : lvl === 4 ? [0.45, 0.8] : [];
  let fxFlash = 0, popped = false, beat = 0;
  // mythic: the screen cuts to black, then rainbow fireworks go off all over it until it all rushes into the chest
  const myth = lvl === 5 && big, fw = [];
  let nextFw = 0.5;
  fx.style.zIndex = '';
  const boom = (bx, by, h, n = 46) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.1, v = 40 + Math.random() * 70, life = 0.9 + Math.random() * 0.8; fw.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, h: h + Math.random() * 60, g: 25 }); } };
  const paint = i => (lvl === 5 ? `hsl(${(performance.now() / 20 + i * 47) % 360} 95% 65%)` : [col, '#ffffff', col, '#ffd36b'][i % 4]);
  const sr = c.getBoundingClientRect(), fcx = (sr.left + sr.width / 2) / 3, fcy = (sr.top + sr.height * 0.55) / 3;
  const spray = (n, speed) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random()); fxParts.push({ x: fcx, y: fcy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 60, life: 1 + Math.random() * 1.5, c: paint(i), s: Math.random() < 0.4 ? 2 : 1 }); } };
  const rain = n => { for (let i = 0; i < n; i++) fxParts.push({ x: Math.random() * FW, y: -Math.random() * FH * 0.8, vx: (Math.random() - 0.5) * 16, vy: 25 + Math.random() * 35, g: 0, life: 4 + Math.random() * 2, c: paint(i), s: Math.random() < 0.5 ? 2 : 1, w: Math.random() * 6 }); };

  const burst = (n, speed, colors, y) => {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      parts.push({ x: cx + (Math.random() - 0.5) * 40, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, life: 0.5 + Math.random() * 0.8, c: colors[i % colors.length], s: Math.random() < 0.3 ? 2 : 1 });
    }
  };
  // tap skips the rattle for everyday pulls; epic and up always play the full show
  $('#opening').onclick = e => { if (big || e.target.closest('button')) return; const t = (performance.now() - t0) / 1000; if (t < POP) t0 = performance.now() - POP * 1000; };
  x.imageSmoothingEnabled = false;
  cancelAnimationFrame(openRaf);
  const frame = now => {
    if ($('#opening').hidden) return;
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    x.clearRect(0, 0, ST_W, ST_H);
    let ox = 0, oy = 0, lift = 0, k = 0;
    if (t < DROP) oy = -Math.round((1 - (t / DROP) ** 2) * 80);
    else if (t < POP) {
      if (!landed) { landed = true; burst(14, 30, ['#c9b79a', '#8a7558'], ST_H - 5); }
      k = (t - DROP) / (POP - DROP);
      ox = Math.round(Math.sin(t * (50 + k * 70)) * (0.6 + k * 2.6));
      oy = Math.sin(t * (18 + k * 18)) > 0.75 - k * 0.4 ? -Math.round(1 + k * 3) : 0;
      lift = Math.max(0, Math.round(k * 6 * (0.4 + 0.6 * Math.sin(t * 12)))); // light leak breathes under 2 Hz
      if (Math.random() < k * 0.8) burst(1, 30, [k < 0.6 ? '#fff6d0' : col], bodyY + oy - 1);
      if (big && beat < beats.length && k >= beats[beat]) { beat++; if (myth) boom(fcx, fcy, Math.random() * 360, 90); else { fxFlash = 0.3; spray(18, 60); } oy -= 6; } // thump
    } else if (!lidS) {
      lidS = { x: cx - CW, y: bodyY - LID_BASE * Z, vx: (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 20), vy: -170, rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * 12 };
      if (still) lidS.y = 999;
      flash = still ? 0 : 0.7;
      burst(40 + lvl * 15, 60 + lvl * 8, [col, '#ffffff', col], bodyY);
      if (lvl >= 3) burst(30, 80, ['#ffd36b', '#ff5ab4', '#6ab7ff', '#7fd67f'], bodyY);
    }
    const open = t >= POP, ko = open ? Math.min(1, (t - POP) / 0.25) : 0;
    if (big) { // ---- whole-screen layer ----
      if (open && !popped) {
        popped = true; fxFlash = 0.6; rings.push(0); // one soft flash, never strobing
        spray(60 + lvl * 30, 150); rain(lvl === 5 ? 260 : lvl === 4 ? 180 : 110);
        banner.className = `slam${lvl === 5 ? ' rainbow' : ''}`;
        fx.style.zIndex = ''; // the black lifts: the card shows again
      }
      if (popped && lvl === 5 && rings.length < 3 && t - POP > rings.length * 0.35) rings.push(0); // mythic: triple shockwave
      if (myth && !open) { // blackout over everything, fireworks leave trails
        fx.style.zIndex = '5';
        fc.fillStyle = `rgba(0,0,0,${t < 0.5 ? 0.12 : 0.24})`; fc.fillRect(0, 0, FW, FH);
        if (t > nextFw && t < POP - 0.55) { // faster and faster
          nextFw = t + 0.34; // never more than 3 bursts a second (seizure safety); they get bigger instead
          boom(FW * (0.1 + Math.random() * 0.8), FH * (0.1 + Math.random() * 0.7), Math.random() * 360, 50 + ((t - 0.5) * 30 | 0) + ((Math.random() * 30) | 0));
        }
        if (t > POP - 0.6) for (let i = 0; i < 8; i++) { // every color rushes into the middle
          const a = Math.random() * Math.PI * 2, R = Math.hypot(FW, FH) / 2, sp = R / Math.max(0.1, POP - t);
          fw.push({ x: fcx + Math.cos(a) * R, y: fcy + Math.sin(a) * R, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, life: 0.25, max: 0.25, h: Math.random() * 360, g: 0 });
        }
      } else {
      fc.clearRect(0, 0, FW, FH);
      fc.fillStyle = `rgba(4,2,8,${open ? 0.6 : 0.6 * k})`; fc.fillRect(0, 0, FW, FH);
      }
      if (myth && open && t - POP < 3 && t > nextFw) { nextFw = t + 0.34; boom(FW * Math.random(), FH * Math.random() * 0.8, Math.random() * 360, 34); } // the party keeps going
      for (let i = fw.length - 1; i >= 0; i--) {
        const p = fw[i];
        p.life -= dt; if (p.life <= 0) { fw.splice(i, 1); continue; }
        p.vx *= 1 - dt * 0.8; p.vy = p.vy * (1 - dt * 0.8) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        fc.fillStyle = `hsl(${p.h % 360} 100% ${45 + 35 * (p.life / p.max)}%)`; fc.fillRect(Math.round(p.x), Math.round(p.y), p.life > p.max * 0.6 ? 2 : 1, p.life > p.max * 0.6 ? 2 : 1);
      }
      if (!open && k > 0 && !myth) { // the screen pulses in the rarity color, faster and faster
        const g = fc.createRadialGradient(fcx, fcy, 10, fcx, fcy, Math.hypot(FW, FH) / 2);
        g.addColorStop(0, 'transparent'); g.addColorStop(1, col);
        fc.globalAlpha = 0.35 * k * (0.5 + 0.5 * Math.sin(t * (4 + k * 8))); // pulse stays under 2 Hz (seizure safety) fc.fillStyle = g; fc.fillRect(0, 0, FW, FH); fc.globalAlpha = 1;
      }
      if (open) { // rays across the whole screen
        const n = 20, R = Math.hypot(FW, FH), ang = t * 0.5;
        fc.save(); fc.translate(fcx, fcy); fc.globalAlpha = Math.min(0.32, (t - POP) * 0.8);
        for (let i = 0; i < n; i += 2) {
          const a1 = ang + (i / n) * Math.PI * 2, a2 = ang + ((i + 1) / n) * Math.PI * 2;
          fc.fillStyle = paint(i); fc.beginPath(); fc.moveTo(0, 0); fc.lineTo(Math.cos(a1) * R, Math.sin(a1) * R); fc.lineTo(Math.cos(a2) * R, Math.sin(a2) * R); fc.fill();
        }
        fc.restore();
      }
      for (let i = 0; i < rings.length; i++) { // shockwaves
        rings[i] += dt * FW * 0.9;
        const a = 1 - rings[i] / FW; if (a <= 0) continue;
        fc.globalAlpha = a; fc.strokeStyle = paint(i); fc.lineWidth = 3;
        fc.beginPath(); fc.arc(fcx, fcy, rings[i], 0, Math.PI * 2); fc.stroke(); fc.globalAlpha = 1;
      }
      for (let i = fxParts.length - 1; i >= 0; i--) {
        const p = fxParts[i];
        p.life -= dt; if (p.life <= 0 || p.y > FH + 4) { fxParts.splice(i, 1); continue; }
        p.vy += p.g * dt; p.x += (p.vx + (p.w != null ? Math.sin(t * 3 + p.w) * 10 : 0)) * dt; p.y += p.vy * dt;
        fc.fillStyle = p.c; fc.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
      if (fxFlash > 0) { fc.fillStyle = `rgba(255,255,255,${fxFlash})`; fc.fillRect(0, 0, FW, FH); fxFlash -= dt * 2; }
      // the card shakes with the chest, then gets one big jolt when it pops
      const jolt = open ? Math.max(0, 1 - (t - POP) * 2) * 10 : 0;
      card.style.transform = !open ? `translate(${ox * 3}px, ${oy * 2}px) rotate(${ox * 0.5}deg)`
        : jolt ? `translate(${(Math.random() - 0.5) * jolt}px, ${(Math.random() - 0.5) * jolt}px)` : '';
    }
    const hx = cx;
    if (open) {
      // the costume springs up out of the chest, then bobs; light rays spin behind it
      const back = q => 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2, sc = 0.3 + 1.7 * back(ko);
      const bob = ko >= 1 && !still ? Math.round(Math.sin(t * 3) * 1.5) : 0;
      const w = img.width * sc, h = img.height * sc, feet = bodyY + 12 - ko * 10 + bob;
      const n = 12, ang = still ? 0 : t * 0.7, R = 46;
      x.save(); x.globalAlpha = Math.min(0.5, ko); x.translate(hx, feet - h / 2);
      const g = x.createRadialGradient(0, 0, 4, 0, 0, R); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); x.fillStyle = g;
      for (let i = 0; i < n; i += 2) { const a1 = ang + (i / n) * Math.PI * 2, a2 = ang + ((i + 1) / n) * Math.PI * 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a1) * R, Math.sin(a1) * R); x.lineTo(Math.cos(a2) * R, Math.sin(a2) * R); x.fill(); }
      x.restore();
      x.drawImage(img, Math.round(hx - w / 2), Math.round(feet - h), Math.round(w), Math.round(h));
      if (ko >= 1 && !still && Math.random() < 0.08) parts.push({ x: hx + (Math.random() - 0.5) * 50, y: feet - Math.random() * h, vx: 0, vy: -6, life: 0.5, c: '#ffffff', s: 1 });
    }
    x.drawImage(body, cx - CW + ox, bodyY + oy, CW * Z, body.height * Z);
    if (!open) {
      if (lift) { x.fillStyle = k < 0.6 ? '#fff6d0' : col; x.fillRect(cx - 26 + ox, bodyY + oy - lift, 52, lift); }
      x.drawImage(lid, cx - CW + ox, bodyY + oy - LID_BASE * Z - lift, CW * Z, LID_H * Z);
    } else if (lidS.y < ST_H + 20) {
      lidS.vy += 640 * dt; lidS.x += lidS.vx * dt; lidS.y += lidS.vy * dt; lidS.rot += lidS.vr * dt;
      x.save(); x.translate(lidS.x + CW, lidS.y + LID_BASE); x.rotate(lidS.rot); x.drawImage(lid, -CW, -LID_BASE, CW * Z, LID_H * Z); x.restore();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += 110 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      x.fillStyle = p.c; x.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    if (flash > 0) { x.fillStyle = `rgba(255,255,255,${flash})`; x.fillRect(0, 0, ST_W, ST_H); flash -= dt * 5; }
    // big pulls let the banner land before the name shows
    if (ko >= 0.6 && !revealed && (!big || t >= POP + 0.7)) { revealed = true; done(); }
    if (!still || !revealed) openRaf = requestAnimationFrame(frame);
  };
  openRaf = requestAnimationFrame(frame);
}
const closeOpening = () => { $('#opening').hidden = true; $('#open-fx').style.zIndex = ''; $('.open-card').style.transform = ''; $('#open-banner').className = ''; };
$('#open-ok').addEventListener('click', closeOpening);
$('#open-wear').addEventListener('click', () => { wear(prize); closeOpening(); });

// ---------- packs: 1, 3, 5 or 7 prompts from one topic, no repeats until the pack runs dry ----------
// (the daily is always 7: everyone, and the friends board, gets the same dig)
const COUNTS = [1, 3, 5, 7], okCount = n => (COUNTS.includes(+n) ? +n : PER_DAY);
store.seen ||= {}; store.count = okCount(store.count);
function packPrompts(id, n = store.count) {
  const all = PACKS[id].prompts;
  let seen = store.seen[id] || [], pool = shuffled(all.length, seed()).filter(i => !seen.includes(i));
  if (pool.length < n) { // pack used up: finish the leftovers, then start a fresh cycle
    pool = [...pool, ...shuffled(all.length, seed()).filter(i => !pool.includes(i))];
    seen = [];
  }
  const pick = pool.slice(0, n);
  store.seen[id] = [...seen, ...pick];
  save();
  return pick.map(i => all[i]);
}
function startPack(id) { pack = id; startDig('pack', packPrompts(id)); }
function renderPacks() {
  $('#count').innerHTML = COUNTS.map(n => `<button type="button" data-count="${n}" class="${store.count === n ? 'on' : ''}" aria-pressed="${store.count === n}"><b>${n}</b><small>${n === 1 ? 'prompt' : 'prompts'}</small></button>`).join('');
  $('#pack-grid').innerHTML = Object.entries(PACKS).map(([id, p]) => {
    const n = (store.seen[id] || []).length;
    return `<button type="button" data-pack="${id}" style="--box:${p.color}"><b>${esc(p.name)}</b><small>${n} / ${p.prompts.length} seen</small><i style="width:${(n / p.prompts.length) * 100}%"></i></button>`;
  }).join('');
}
$('#count').addEventListener('click', e => { const b = e.target.closest('[data-count]'); if (b) { store.count = okCount(b.dataset.count); save(); renderPacks(); } });
$('#pack-grid').addEventListener('click', e => { const b = e.target.closest('[data-pack]'); if (b) startPack(b.dataset.pack); });

// ---------- Burrow Pass: rewards for your best daily streak ----------
// by day 14 the coin rewards alone (390) open five Wild Boxes
const PASS = [
  { day: 1, coins: 30 }, { day: 2, skin: 'hamster' }, { day: 3, coins: 60 }, { day: 5, skin: 'frog' },
  { day: 7, coins: 100 }, { day: 10, skin: 'koala' }, { day: 14, coins: 200 }, { day: 21, coins: 300 }, { day: 30, skin: 'royal' },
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
// The host (who made the party) relays everything. The leader (crown) runs the party: topic, speed, start,
// lock, kick, pass the crown. The leader starts as the host and goes back to the host if the leader leaves.
const PARTY0 = () => ({ peer: null, host: false, code: '', conns: [], hostConn: null, members: [], me: null, leader: null, pick: 'mix', count: PER_DAY, diff: 'normal', locked: false, style: 'dig', hp: null });
const party = PARTY0();
store.name ||= 'Groundhog';
$('#party-name').value = store.name;
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} .'_-]/gu, '').trim().slice(0, 14) || 'Groundhog';
const okSkin = k => (COSTUME_ART[k] ? k : 'groundhog');
// ---------- party line ----------
// Messages go through our own site (/sb -> Supabase party_sync), not peer-to-peer: school Wi-Fi blocks WebRTC and
// the PeerJS server, which left guests stuck on "Joining...". Same shape as PeerJS (Peer, connect, on, send) so the
// party code above and below didn't change. Each peer polls about twice a second while in a party.
const PARTY_RPC = location.origin + '/sb/rest/v1/rpc/party_sync', PARTY_KEY = 'sb_publishable_NvM_xPnRLMXOeF-Xcilznw_mWHqWDZD';
// Background tabs slow timers to about once a minute, so a host who switched away to send the code couldn't let
// friends in (joins timed out, then worked on the 3rd try). A worker's timer isn't slowed: the line keeps polling.
const lineTick = (() => {
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' })));
    const cbs = new Map(); let n = 0;
    w.onmessage = e => { const f = cbs.get(e.data); cbs.delete(e.data); f?.(); };
    return (f, ms) => { cbs.set(++n, f); w.postMessage([n, ms]); };
  } catch { return (f, ms) => setTimeout(f, ms); }
})();
class Emitter {
  h = {};
  on(e, f) { (this.h[e] ||= []).push(f); return this; }
  emit(e, ...a) { (this.h[e] || []).slice().forEach(f => f(...a)); }
}
class Line extends Emitter {
  constructor(me, peer) { super(); this.me = me; this.peer = peer; this.open = false; }
  send(d) { if (this.open) this.me.out.push({ to: this.peer, body: d }); }
  close() { if (this.open) this.me.out.push({ to: this.peer, body: { t: '__bye' } }); this.drop(); }
  drop() { if (this.done) return; this.done = true; this.open = false; this.me.lines.delete(this.peer); this.emit('close'); }
}
class RelayPeer extends Emitter {
  constructor(id) {
    super();
    this.id = id || 'g-' + crypto.randomUUID().slice(0, 18);
    this.out = []; this.lines = new Map(); this.destroyed = false; this.disconnected = false; this.claim = true;
    setTimeout(() => this.sync(), 0);
  }
  connect(id) {
    const l = new Line(this, id); this.lines.set(id, l);
    this.out.push({ to: id, body: { t: '__open' } });
    // a host whose phone is asleep answers late: say so, and keep waiting a good while before giving up
    setTimeout(() => { if (!l.open && !l.done) this.emit('slow'); }, 5000);
    setTimeout(() => { if (!l.open && !l.done) { l.done = true; this.lines.delete(id); this.emit('error', { type: 'peer-unavailable' }); } }, 40000);
    return l;
  }
  reconnect() {}
  destroy() {
    if (this.destroyed) return;
    this.lines.forEach(l => l.close()); this.destroyed = true;
    if (this.out.length) this.post(); // say bye
  }
  post() {
    // the server takes 40 messages / 16 KB a call. A big party's updates overran that, the call failed, and the same
    // batch retried forever: the party froze. Send what fits; the rest goes next tick
    const msgs = []; let size = 0;
    while (this.out.length && msgs.length < 40) {
      const n = JSON.stringify(this.out[0]).length;
      if (n > 15000) { this.out.shift(); continue; } // can't ever fit: drop it rather than jam the line
      if (msgs.length && size + n > 12000) break;
      msgs.push(this.out.shift()); size += n;
    }
    return fetch(PARTY_RPC, { method: 'POST', signal: AbortSignal.timeout(8000), keepalive: this.destroyed, // bye still goes out as the tab closes
      headers: { apikey: PARTY_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ me: this.id, msgs, watch: [...this.lines.keys()].slice(0, 10), claim: this.claim }) })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('party server ' + r.status))))
      .catch(e => { this.out.unshift(...msgs); throw e; }); // keep them for the next try
  }
  async sync() {
    if (this.destroyed) return;
    try {
      const r = await this.post();
      if (this.claim) {
        if (r.taken) { this.destroyed = true; return this.emit('error', { type: 'unavailable-id' }); }
        this.claim = false; this.emit('open', this.id);
      }
      if (this.disconnected) this.disconnected = false;
      for (const { from, body } of r.msgs || []) {
        let l = this.lines.get(from);
        if (body?.t === '__open') {
          if (l) { this.out.push({ to: from, body: { t: '__ok' } }); continue; } // they lost us for a moment: say hi again
          l = new Line(this, from); l.open = true; this.lines.set(from, l);
          this.out.push({ to: from, body: { t: '__ok' } });
          this.emit('connection', l);
        } else if (!l) continue;
        else if (body?.t === '__ok') { if (!l.open) { l.open = true; l.emit('open'); } }
        else if (body?.t === '__bye') l.drop();
        else if (l.open) l.emit('data', body);
      }
      for (const id of r.gone || []) {
        const l = this.lines.get(id);
        if (l && !l.open) { l.done = true; this.lines.delete(id); this.emit('error', { type: 'peer-unavailable' }); }
        else l?.drop();
      }
    } catch (e) {
      if (this.claim) { this.destroyed = true; return this.emit('error', { message: "couldn't reach the party server" }); }
      if (!this.disconnected) { this.disconnected = true; this.emit('disconnected'); }
    }
    if (!this.destroyed) lineTick(() => this.sync(), this.out.length ? 150 : 500);
  }
}
const loadPeer = async () => RelayPeer;
addEventListener('pagehide', () => party.peer?.destroy()); // closing the tab says bye, so friends see you leave right away
// busy: a little digging spinner so joining never looks frozen
const partyStatus = (t, busy = false) => { const el = $('#party-status'); el.textContent = t; el.classList.toggle('busy', busy); };
const myInfo = () => ({ name: store.name, skin: world.skin });

// what I tell the party about me (name, costume, score)
function partyMe(info) {
  if (!party.peer) return;
  if (party.host) { Object.assign(party.members.find(m => m.id === party.me) || {}, myInfo(), info); broadcast(); }
  else if (party.hostConn?.open) { party.mine = { ...party.mine, ...myInfo(), ...info }; party.hostConn.send({ t: 'me', ...party.mine }); }
}
function broadcast() {
  if (!party.members.some(m => m.id === party.leader)) party.leader = party.me; // the leader left: crown back to the host
  if (party.hp?.on) potatoFix(); // someone left mid-game
  const msg = { t: 'party', code: party.code, members: party.members, leader: party.leader, pick: party.pick, count: party.count, diff: party.diff, locked: party.locked, style: party.style };
  party.conns.forEach(c => c.open && c.send(msg));
  renderParty();
}
const okPick = k => (k === 'mix' || PACKS[k] ? k : 'mix');
const okDiff = k => (DIFFS[k] ? k : 'normal');
// leader commands; the host runs them (from itself, or from a guest only if that guest holds the crown)
function runCmd(d) {
  if (d.c === 'set') {
    if (d.pick != null) party.pick = okPick(d.pick); if (d.diff != null) party.diff = okDiff(d.diff);
    if (d.count != null) party.count = okCount(d.count);
    if (d.style != null) party.style = okStyle(d.style);
  }
  if (d.c === 'lock') party.locked = !!d.on;
  if (d.c === 'lead' && party.members.some(m => m.id === d.id)) { party.leader = String(d.id); toast(`${party.members.find(m => m.id === d.id).name} is the party leader now.`); }
  if (d.c === 'kick' && d.id !== party.me) {
    const conn = party.conns.find(c => c.peer === d.id);
    if (conn) { conn.open && conn.send({ t: 'kicked' }); setTimeout(() => conn.close(), 300); }
    party.members = party.members.filter(m => m.id !== d.id);
  }
  if (d.c === 'start') return startParty();
  broadcast();
}
function leaderDo(d) {
  if (party.leader !== party.me) return;
  if (party.host) runCmd(d); else if (party.hostConn?.open) party.hostConn.send({ t: 'cmd', ...d });
}
// the host trusts nobody: every field from a guest is checked
function hostGot(conn, d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'cmd') { if (conn.peer === party.leader && ['set', 'lock', 'lead', 'kick', 'start'].includes(d.c)) runCmd({ c: d.c, pick: d.pick, count: d.count, diff: d.diff, style: d.style, on: d.on, id: String(d.id || '') }); return; }
  if (d.t === 'hpa') return potatoAnswer(conn.peer, String(d.a || '').slice(0, 40));
  if (d.t === 'poke') return relayPoke(conn.peer, String(d.to || ''));
  if (d.t !== 'me') return;
  let m = party.members.find(x => x.id === conn.peer);
  if (!m) {
    if (party.locked || party.members.length >= 8) { conn.send({ t: 'locked' }); return setTimeout(() => conn.close(), 300); }
    m = { id: conn.peer, total: 0, n: 0, done: false }; party.members.push(m); toast(`${cleanName(d.name)} joined!`);
  }
  Object.assign(m, { name: cleanName(d.name), skin: okSkin(d.skin) });
  if ('total' in d) Object.assign(m, { total: Math.max(0, Math.min(1e5, +d.total || 0)), n: Math.max(0, Math.min(99, +d.n || 0)), done: !!d.done });
  broadcast();
}
function guestGot(d) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'party' && Array.isArray(d.members)) {
    party.code = String(d.code).slice(0, 4);
    party.members = d.members.slice(0, 8).map(m => ({ id: String(m.id), name: cleanName(m.name), skin: okSkin(m.skin), total: +m.total || 0, n: +m.n || 0, done: !!m.done }));
    Object.assign(party, { leader: String(d.leader), pick: okPick(d.pick), count: okCount(d.count), diff: okDiff(d.diff), locked: !!d.locked, style: okStyle(d.style) });
    renderParty();
  }
  if (d.t === 'hp') gotPotato(d.hp);
  if (d.t === 'poked') gotPoke(String(d.from), String(d.to));
  if (d.t === 'kicked' || d.t === 'locked') {
    party.bye = true; leaveParty();
    partyStatus(d.t === 'kicked' ? 'The party leader removed you from the party.' : 'That party is locked or full.');
  }
  if (d.t === 'start' && Array.isArray(d.prompts) && d.prompts.length) {
    if (!$('#play').hidden) return toast('Your party started a dig. Finish this one, then catch the next!');
    $('#opening').hidden = true;
    startDig('party', d.prompts.slice(0, PER_DAY).map(q => String(q).slice(0, 80)), Math.max(8, Math.min(60, +d.time || 30)));
  }
}
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
// one party at a time: double taps on Make/Join used to open a second connection (two of you)
let connecting = false;
async function createParty(tries = 3, retry) {
  if ((connecting && !retry) || party.peer) return;
  connecting = true;
  partyStatus('Making a party...', true);
  try {
    const Peer = await loadPeer();
    const code = Array.from({ length: 4 }, () => CODE_ABC[(Math.random() * CODE_ABC.length) | 0]).join('');
    const peer = new Peer('daily-digs-' + code);
    peer.on('open', id => {
      if (party.peer === peer) return; // reconnected to the party server, nothing else changes
      connecting = false;
      Object.assign(party, PARTY0(), { peer, host: true, code, me: id, leader: id, diff: store.diff, members: [{ id, ...myInfo(), total: 0, n: 0, done: false }] });
      partyStatus('Tell your friends the code.'); broadcast();
    });
    peer.on('connection', conn => {
      party.conns.push(conn);
      conn.on('data', d => hostGot(conn, d));
      conn.on('close', () => { party.conns = party.conns.filter(c => c !== conn); party.members = party.members.filter(m => m.id !== conn.peer); broadcast(); });
    });
    // phones drop the party server when you switch apps (to send the code): sign back in so friends can still join
    peer.on('disconnected', () => { if (party.peer === peer && !peer.destroyed) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 1000); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && tries > 0 && party.peer !== peer) { peer.destroy(); return createParty(tries - 1, true); }
      if (!party.peer) { connecting = false; partyStatus(`Couldn't make a party (${e.type || e.message}).`); }
    });
  } catch (e) { connecting = false; partyStatus(e.message); }
}
// guests: a dropped line (app switch, wifi blip) retries a few times before giving up on the party
function hookHost(peer, code, tries) {
  const conn = peer.connect('daily-digs-' + code, { reliable: true });
  conn.on('open', () => {
    connecting = false;
    Object.assign(party, { peer, host: false, code, me: peer.id, hostConn: conn, mine: party.mine || {} });
    partyStatus(''); partyMe({});
  });
  conn.on('data', guestGot);
  conn.on('close', () => {
    if (party.peer !== peer || party.hostConn !== conn || party.bye) return;
    if (tries > 0 && !peer.destroyed) { partyStatus('Lost the party, reconnecting...', true); return setTimeout(() => hookHost(peer, code, tries - 1), 1500); }
    leaveParty(); toast('The party ended.');
  });
}
async function joinParty(code) {
  code = code.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4) return partyStatus('Party codes are 4 letters.');
  if (connecting || party.peer) return;
  connecting = true;
  partyStatus('Joining...', true);
  try {
    const Peer = await loadPeer(), peer = new Peer();
    peer.on('open', () => { if (!party.hostConn) hookHost(peer, code, 3); });
    peer.on('slow', () => { if (!party.hostConn) partyStatus("Knocking... the host's screen may be asleep. Ask them to open the game.", true); });
    peer.on('disconnected', () => { if (party.peer === peer && !peer.destroyed) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 1000); });
    peer.on('error', e => {
      if (party.peer === peer) { // already in: a lost line retries, but a host that's gone is gone
        if (e.type === 'peer-unavailable') { party.bye = true; leaveParty(); toast('The party ended.'); }
        return;
      }
      connecting = false; peer.destroy();
      partyStatus(e.type === 'peer-unavailable' ? 'No party with that code.' : `Couldn't join (${e.type || e.message}).`);
    });
  } catch (e) { connecting = false; partyStatus(e.message); }
}
document.addEventListener('visibilitychange', () => { const p = party.peer; if (!document.hidden && p && p.disconnected && !p.destroyed) p.reconnect(); });
function leaveParty() {
  const p = party.peer;
  connecting = false;
  Object.assign(party, PARTY0());
  p?.destroy();
  renderParty();
}
async function startParty() {
  if (!party.host || !(await wakeJudge())) return toast('The AI judge is offline, so nobody can dig right now.');
  if (party.style === 'potato') return startPotato();
  const pick = party.pick, n = party.count, time = DIFFS[party.diff].time;
  const list = pick === 'mix' ? shuffled(PROMPTS.length, seed()).slice(0, n).map(i => PROMPTS[i])
    : shuffled(PACKS[pick].prompts.length, seed()).slice(0, n).map(i => PACKS[pick].prompts[i]);
  party.members.forEach(m => Object.assign(m, { total: 0, n: 0, done: false }));
  broadcast();
  party.conns.forEach(c => c.open && c.send({ t: 'start', prompts: list, time }));
  startDig('party', list, time);
}
const sorted = () => [...party.members].sort((a, b) => b.total - a.total);
const okStyle = k => (k === 'potato' ? 'potato' : 'dig');

// ---------- Shadow Dodge (hot potato, groundhog style): one prompt, one groundhog up out of its burrow ----------
// Whoever is up names an answer to duck back down, and the next groundhog pops up. The clouds part on a hidden clock
// (10-30 s, shared by the party, still running between turns; ducking with under 8 s left tops it back up to 8).
// When the sun breaks through, whoever is up sees their shadow: one of their 2 lives gone, new prompt.
// No repeats within a prompt. Last groundhog standing wins. The host runs the clock and judges every answer.
const LIVES = 2, POTATO_PROMPTS = PROMPTS.filter(p => !/\bword\b/i.test(p));
const hpHost = { fuseEnd: 0, total: 1, judging: false, timer: 0 };
const alive = hp => hp.order.filter(id => hp.lives[id] > 0);
const nextAlive = (hp, id) => { const a = alive(hp); return a[(a.indexOf(id) + 1) % a.length] || a[0]; };
function startPotato() {
  if (!party.host || party.members.length < 2) return toast('Shadow Dodge needs at least 2 players.');
  const order = party.members.map(m => m.id);
  party.hp = { on: true, order, lives: Object.fromEntries(order.map(id => [id, LIVES])), names: {}, used: [], last: null, popped: null, winner: null, n: 0, heat: 0 };
  newFuse(order[(Math.random() * order.length) | 0]);
  clearInterval(hpHost.timer);
  hpHost.timer = setInterval(() => { // the host's clock: the sun comes out when the hidden clock runs out
    const hp = party.hp;
    if (!hp?.on || !party.host) return clearInterval(hpHost.timer);
    const left = hpHost.fuseEnd - Date.now();
    if (left <= 0) return hpHost.judging ? undefined : blowUp(); // an answer sent in time still gets its verdict
    const heat = Math.min(3, Math.floor(4 * (1 - left / hpHost.total))); // the clouds thin out in steps
    if (heat !== hp.heat) { hp.heat = heat; sendPotato(); }
  }, 200);
  sendPotato();
}
function newFuse(holder) {
  const hp = party.hp, avoid = new Set([hp.prompt]);
  let q; do q = POTATO_PROMPTS[(Math.random() * POTATO_PROMPTS.length) | 0]; while (avoid.has(q));
  Object.assign(hp, { holder, prompt: q, used: [], n: hp.n + 1, heat: 0 });
  hpHost.total = 10000 + Math.random() * 20000; hpHost.fuseEnd = Date.now() + hpHost.total;
}
function blowUp() {
  const hp = party.hp, id = hp.holder;
  hp.lives[id] = Math.max(0, hp.lives[id] - 1);
  hp.popped = { id, at: Date.now() }; hp.last = null;
  const a = alive(hp);
  if (a.length <= 1) { hp.on = false; hp.winner = a[0] || id; clearInterval(hpHost.timer); }
  else newFuse(hp.lives[id] > 0 ? id : nextAlive(hp, id));
  sendPotato();
}
// someone left: drop them, the next groundhog pops up, maybe end the game
function potatoFix() {
  const hp = party.hp, here = new Set(party.members.map(m => m.id));
  hp.order.forEach(id => { if (!here.has(id)) hp.lives[id] = 0; });
  const a = alive(hp);
  if (a.length <= 1) { hp.on = false; hp.winner = a[0] || null; clearInterval(hpHost.timer); }
  else if (!here.has(hp.holder)) hp.holder = nextAlive(hp, hp.holder) || a[0];
  party.conns.forEach(c => c.open && c.send({ t: 'hp', hp }));
}
function potatoAnswer(from, text) {
  const hp = party.hp;
  if (!party.host || !hp?.on || from !== hp.holder || hpHost.judging || !text.trim()) return;
  hpHost.judging = true; // the hidden clock keeps running: junk answers don't buy time
  hp.thinking = { id: from, a: text }; sendPotato();
  const n = hp.n, at = Date.now();
  judge(hp.prompt, text).catch(() => { hpHost.fuseEnd += Date.now() - at; wakeJudge(); return { valid: false, answer: text, why: 'the AI judge is offline, try again' }; }).then(r => {
    hpHost.judging = false; hp.thinking = null;
    if (!hp.on || hp.n !== n) return sendPotato();
    const key = norm(r.answer || text), dupe = hp.used.some(u => norm(u) === key);
    const ok = r.valid && !dupe;
    hp.last = { id: from, a: r.answer || text, ok, why: dupe ? 'already said' : r.why || "doesn't fit" };
    if (ok) { hp.used.push(r.answer || text); hp.holder = nextAlive(hp, from); hpHost.fuseEnd = Math.max(Date.now() + 8000, hpHost.fuseEnd); }
    sendPotato();
  });
}
function sendPotato() {
  const hp = party.hp;
  hp.names = Object.fromEntries(party.members.map(m => [m.id, m.name]));
  hp.skins = Object.fromEntries(party.members.map(m => [m.id, m.skin]));
  party.conns.forEach(c => c.open && c.send({ t: 'hp', hp }));
  gotPotato(hp, true);
}
let popSeen = 0, shDone = 0; // shDone: the n of a finished game this player closed
function gotPotato(h, mine) {
  if (!h || typeof h !== 'object' || !Array.isArray(h.order)) return;
  const ids = h.order.slice(0, 8).map(String), str = (v, n) => String(v ?? '').slice(0, n);
  const hp = mine ? h : {
    on: !!h.on, order: ids, holder: str(h.holder, 40), prompt: str(h.prompt, 80), n: +h.n || 0, winner: h.winner ? str(h.winner, 40) : null,
    heat: Math.max(0, Math.min(3, +h.heat || 0)),
    lives: Object.fromEntries(ids.map(id => [id, Math.max(0, Math.min(LIVES, +h.lives?.[id] || 0))])),
    names: Object.fromEntries(ids.map(id => [id, cleanName(h.names?.[id])])), skins: Object.fromEntries(ids.map(id => [id, okSkin(h.skins?.[id])])),
    used: Array.isArray(h.used) ? h.used.slice(-60).map(u => str(u, 40)) : [],
    last: h.last ? { id: str(h.last.id, 40), a: str(h.last.a, 40), ok: !!h.last.ok, why: str(h.last.why, 60) } : null,
    thinking: h.thinking ? { id: str(h.thinking.id, 40), a: str(h.thinking.a, 40) } : null,
    popped: h.popped ? { id: str(h.popped.id, 40), at: +h.popped.at || 0 } : null,
  };
  const wasOn = party.hp?.on;
  party.hp = hp;
  if (hp.on && !wasOn) { $('#opening').hidden = true; shDone = 0; shBuilt = ''; }
  if (hp.popped && hp.popped.at !== popSeen) {
    popSeen = hp.popped.at;
    const el = $('#shadow'); el.classList.remove('sunburst'); void el.offsetWidth; el.classList.add('sunburst');
    shShadow = { id: hp.popped.id, until: Date.now() + 1600 };
    if (hp.popped.id === party.me) world.shake = 3;
  }
  renderParty();
}
let shBuilt = '', shShadow = null;
function renderPotato() {
  const hp = party.hp, el = $('#shadow');
  el.hidden = !hp || !party.peer || shDone === hp.n + 1;
  if (el.hidden) return;
  const name = id => esc(hp.names?.[id] || 'Groundhog'), up = hp.on ? hp.holder : null, mine = hp.on && up === party.me && !hp.thinking;
  el.dataset.heat = hp.on ? hp.heat || 0 : 3;
  el.classList.toggle('mine', mine);
  $('#sh-head').textContent = hp.on ? `${alive(hp).length} groundhogs left` : 'Game over';
  // burrows: build once per game, then just flip classes so the pop-up animation plays
  if (shBuilt !== hp.order.join()) {
    shBuilt = hp.order.join();
    $('#sh-burrows').innerHTML = hp.order.map(id => `<li class="burrow" data-id="${esc(id)}"><div class="hole"><canvas data-c="${hp.skins?.[id] || 'groundhog'}"></canvas></div>`
      + `<span class="sh-name">${name(id)}${id === party.me ? ' <small>(you)</small>' : ''}</span><b class="sh-lives"></b></li>`).join('');
    $('#sh-burrows').querySelectorAll('canvas').forEach(c => paintCostume(c, c.dataset.c));
  }
  const shadowed = shShadow && Date.now() < shShadow.until ? shShadow.id : null;
  $('#sh-burrows').querySelectorAll('.burrow').forEach(b => {
    const id = b.dataset.id;
    b.classList.toggle('up', id === up || id === shadowed || (!hp.on && id === hp.winner));
    b.classList.toggle('out', !hp.lives[id]);
    b.classList.toggle('shadowed', id === shadowed);
    b.querySelector('.sh-lives').innerHTML = '<i class="life"></i>'.repeat(hp.lives[id] || 0) || 'out';
  });
  if (shadowed) setTimeout(renderPotato, shShadow.until - Date.now() + 20);
  $('#sh-prompt').textContent = hp.on ? hp.prompt : hp.winner ? `${hp.names?.[hp.winner] || 'Someone'} wins!` : 'Game over';
  $('#sh-turn').innerHTML = !hp.on ? 'Last groundhog in the burrow.'
    : hp.thinking ? `${name(hp.thinking.id)} says <b>${esc(hp.thinking.a)}</b>... the judge is thinking`
    : mine ? 'You are up! Name one to duck back down.' : `${name(up)} is up...`;
  $('#sh-form').hidden = !hp.on;
  const inp = $('#sh-in'), was = inp.disabled;
  inp.disabled = $('#sh-form button').disabled = !mine;
  inp.placeholder = mine ? 'Type an answer, fast!' : `Wait for ${hp.names?.[up] || 'them'}...`;
  if (mine && was) { inp.value = ''; inp.focus(); }
  $('#sh-msg').className = hp.last ? (hp.last.ok ? 'good' : 'bad') : '';
  $('#sh-msg').innerHTML = shadowed ? `${shadowed === party.me ? 'You' : name(shadowed)} saw ${shadowed === party.me ? 'your' : 'their'} shadow! Six more weeks of winter.`
    : hp.last ? `${name(hp.last.id)}: <b>${esc(hp.last.a)}</b> ${hp.last.ok ? 'counts! Ducked down.' : `doesn't count (${esc(hp.last.why)}).`}` : '';
  $('#sh-used').innerHTML = hp.on && hp.used.length ? hp.used.map(u => `<span>${esc(u)}</span>`).join('') : '';
  $('#sh-over').hidden = hp.on;
  $('#sh-again').hidden = hp.on || party.leader !== party.me;
}
$('#sh-form').addEventListener('submit', e => {
  e.preventDefault();
  const a = $('#sh-in').value.trim(); if (!a || !party.hp?.on) return;
  $('#sh-in').disabled = true;
  if (party.host) potatoAnswer(party.me, a.slice(0, 40)); else party.hostConn?.open && party.hostConn.send({ t: 'hpa', a: a.slice(0, 40) });
});
$('#sh-burrows').addEventListener('click', e => { // poke a friend's groundhog right in its burrow
  const b = e.target.closest('.burrow'); if (!b || b.dataset.id === party.me) return;
  world.onPokeMate(b.dataset.id); shWiggle(b.dataset.id);
});
function shWiggle(id) {
  const b = [...document.querySelectorAll('#sh-burrows .burrow')].find(x => x.dataset.id === id); if (!b) return;
  b.classList.remove('poked'); void b.offsetWidth; b.classList.add('poked');
}
$('#sh-back').addEventListener('click', () => { shDone = (party.hp?.n || 0) + 1; renderPotato(); openTab('party'); });
$('#sh-again').addEventListener('click', () => leaderDo({ c: 'start' }));
$('#sh-leave').addEventListener('click', () => { leaveParty(); partyStatus('You left the party.'); $('#shadow').hidden = true; openTab('party'); });

// ---------- pokes: tap a friend's groundhog and they feel it (and everyone sees it) ----------
let pokeAt = 0;
world.onPokeMate = id => {
  if (!party.peer || Date.now() - pokeAt < 250) return; pokeAt = Date.now();
  if (party.host) relayPoke(party.me, id); else party.hostConn?.open && party.hostConn.send({ t: 'poke', to: id });
};
function relayPoke(from, to) {
  if (!party.members.some(m => m.id === to)) return;
  party.conns.forEach(c => c.open && c.send({ t: 'poked', from, to }));
  gotPoke(from, to);
}
function gotPoke(from, to) {
  if (to === party.me) { poke(); toast(`${party.members.find(m => m.id === from)?.name || 'Someone'} poked you!`); }
  else pokeMate(to);
  shWiggle(to);
}

// ---------- layout: on wide screens the groundhog digs in the middle of the space right of the card ----------
function layoutLane() {
  if (innerWidth < 900) { world.lane = null; return; }
  const c = [...document.querySelectorAll('main .card')].find(e => !e.hidden);
  if (!c) return; // nothing showing (climbing out): keep the lane where it is
  const right = c.getBoundingClientRect().right;
  world.lane = { c: Math.round((right + innerWidth) / 2 / S), w: (innerWidth - right) / S };
}
addEventListener('resize', () => { layoutLane(); renderMap(); });

// ---------- party map: everyone's depth on a strip at the right edge, and friends digging beside you ----------
// every teammate gets their own colour, the same on their name tag and their map pin
const MATE_COLORS = ['#ff7a7a', '#5cc8ff', '#7ee08a', '#c99bff', '#ff9f43', '#4de0d0', '#ff8ad8'];
const mateColor = id => MATE_COLORS[Math.max(0, party.members.findIndex(m => m.id === id)) % MATE_COLORS.length];
function renderMap() {
  const el = $('#party-map'), on = mode === 'party' && !!party.peer && (!$('#play').hidden || !$('#end').hidden);
  el.hidden = !on;
  if (!on) { world.friends = []; return; }
  const ms = party.members.map(m => ({ ...m, total: m.id === party.me ? depth : m.total }));
  const max = Math.max(1000, Math.ceil((Math.max(...ms.map(m => m.total)) * 1.15) / 500) * 500);
  $('#map-max').textContent = `${max.toLocaleString()} m`;
  // the strip wears the layers you'd dig through
  const stops = [], from = [0, ...LAYERS.map(l => l.to)];
  LAYERS.forEach((l, i) => { const a = Math.min(100, (from[i] / max) * 100), b = Math.min(100, (l.to / max) * 100); if (a < 100) stops.push(`${l.c[0]} ${a}%`, `${l.c[0]} ${b}%`); });
  el.querySelector('.track').style.background = `linear-gradient(${stops.join(',')})`;
  // pins, pushed apart so names don't overlap
  const H = el.clientHeight || 400; let last = -99;
  $('#map-pins').innerHTML = [...ms].sort((a, b) => a.total - b.total).map(m => {
    const y = Math.max((m.total / max) * H, last + 30); last = y;
    return `<div class="pin${m.id === party.me ? ' me' : ''}" style="top:${y}px"><canvas data-c="${m.skin}"></canvas><span${m.id === party.me ? '' : ` style="color:${mateColor(m.id)}"`}>${esc(m.name)} · ${m.total.toLocaleString()} m</span></div>`;
  }).join('');
  el.querySelectorAll('canvas').forEach(c => paintCostume(c, c.dataset.c));
  // friends in tunnels next to yours, as many as fit beside you on screen
  const lane = world.lane || { c: AW / 2, w: AW }, old = world.friends || [];
  // spread them evenly, as close as burrows can sit without merging, so a big party still fits on screen. Left of you
  // the wiggle may tuck an edge under the card; on the right they stop short of this depth map
  const mates = ms.filter(m => m.id !== party.me).slice(0, 6), rows = Math.ceil(mates.length / 2) || 1;
  const gap = Math.round(Math.max(29, Math.min(34, (lane.w / 2 - 12) / rows)));
  const room = { [-1]: lane.w / 2 + 4, 1: lane.w / 2 - Math.ceil(105 / S) }, slots = [];
  for (let k = 1; k <= 6 && slots.length < mates.length; k++) for (const sd of [-1, 1]) if (gap * k + 14 < room[sd] && slots.length < mates.length) slots.push([sd * gap * k, k]);
  world.friends = mates.slice(0, slots.length).map((m, i) => ({
    id: m.id, skin: m.skin, name: m.name, color: mateColor(m.id), m: m.total, shown: old.find(f => f.id === m.id)?.shown,
    off: slots[i][0], lift: gap < 34 && slots[i][1] % 2 === 0 ? 9 : 0, // every other row's name tags step up so they don't overlap
  }));
}
function renderBoard() {
  renderMap();
  const html = sorted().map((m, i) => `<li class="${m.id === party.me ? 'me' : ''}"><span>${i + 1}. ${esc(m.name)}</span><b>${m.total.toLocaleString()} m</b><small>${m.done ? 'done' : `${m.n}/${qs?.length || PER_DAY}`}</small></li>`).join('');
  $('#party-board').innerHTML = $('#party-results').innerHTML = html;
}
// in a party, the menus stand on the snow so you can see your squad around you
function toSurface() {
  if (party.peer && world.started && $('#play').hidden && $('#end').hidden) resetWorld(0, false);
}
function renderParty() {
  toSurface();
  const inP = !!party.peer, lead = inP && party.leader === party.me, host = party.members[0]?.id;
  $('#party-dot').hidden = !inP;
  $('#party-out').hidden = inP; $('#party-in').hidden = !inP;
  $('#party-code').innerHTML = inP ? `Code <b>${esc(party.code)}</b>${party.locked ? ' (locked)' : ''}` : '';
  $('#party-members').innerHTML = party.members.map(m => {
    const tags = [m.id === party.me && 'you', m.id === party.leader && 'leader', m.id === host && m.id !== party.leader && 'host'].filter(Boolean).join(' · ');
    const ctl = lead && m.id !== party.me ? `<span class="ctl"><button type="button" data-lead="${esc(m.id)}" title="Make leader">Crown</button>${m.id !== host ? `<button type="button" data-kick="${esc(m.id)}" title="Remove from party">Kick</button>` : ''}</span>` : '';
    return `<li class="${m.id === party.leader ? 'lead' : ''}"><canvas data-c="${m.skin}"></canvas><span>${esc(m.name)}${tags ? `<small>${tags}</small>` : ''}</span>${ctl}</li>`;
  }).join('');
  document.querySelectorAll('#party-members canvas').forEach(c => paintCostume(c, c.dataset.c));
  $('#party-pick').value = party.pick; $('#party-speed').value = party.diff; $('#party-count').value = party.count;
  $('#party-pick').disabled = $('#party-speed').disabled = $('#party-count').disabled = !lead;
  $('#party-start').hidden = $('#party-lock').hidden = !lead;
  $('#party-lock').textContent = party.locked ? 'Unlock the party' : 'Lock the party (no new joins)';
  const d = DIFFS[party.diff];
  $('#party-style').value = party.style; $('#party-style').disabled = !lead;
  const potato = party.style === 'potato';
  $('#party-start').textContent = potato ? 'Start Shadow Dodge' : `Start the party dig (${party.count} prompt${party.count > 1 ? 's' : ''}, ${d.name})`;
  $('#party-start').hidden = !lead || !!party.hp?.on;
  const playing = !!party.hp?.on; // mid-game: just the game, no lobby clutter
  $('#party-pick').parentElement.parentElement.hidden = potato || playing;
  $('#party-style').parentElement.hidden = $('#party-members').hidden = playing;
  renderPotato();
  $('#party-wait').hidden = lead || playing;
  $('#party-wait').textContent = `Waiting for ${party.members.find(m => m.id === party.leader)?.name || 'the leader'} (leader) to start...`;
  world.crew = party.members.filter(m => m.id !== party.me).slice(0, 6).map(m => ({ id: m.id, skin: m.skin, name: m.name, color: mateColor(m.id) }));
  renderBoard();
}
$('#party-pick').innerHTML = `<option value="mix">Mixed bag</option>` + Object.entries(PACKS).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('');
$('#party-speed').innerHTML = Object.entries(DIFFS).map(([id, d]) => `<option value="${id}">${d.name} (${d.time}s)</option>`).join('');
$('#party-pick').addEventListener('change', () => leaderDo({ c: 'set', pick: $('#party-pick').value }));
$('#party-count').innerHTML = COUNTS.map(n => `<option value="${n}">${n}</option>`).join('');
$('#party-count').addEventListener('change', () => leaderDo({ c: 'set', count: $('#party-count').value }));
$('#party-style').addEventListener('change', () => leaderDo({ c: 'set', style: $('#party-style').value }));
$('#party-speed').addEventListener('change', () => leaderDo({ c: 'set', diff: $('#party-speed').value }));
$('#party-lock').addEventListener('click', () => leaderDo({ c: 'lock', on: !party.locked }));
$('#party-members').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.lead) leaderDo({ c: 'lead', id: b.dataset.lead });
  if (b.dataset.kick) leaderDo({ c: 'kick', id: b.dataset.kick });
});
$('#party-name').addEventListener('change', () => { store.name = cleanName($('#party-name').value); $('#party-name').value = store.name; save(); partyMe({}); });
$('#party-create').addEventListener('click', () => createParty());
$('#party-join').addEventListener('submit', e => { e.preventDefault(); joinParty($('#party-code-in').value); });
$('#party-start').addEventListener('click', () => leaderDo({ c: 'start' }));
$('#party-leave').addEventListener('click', () => { leaveParty(); partyStatus('You left the party.'); });

// ---------- tabs ----------
const TABS = {
  home, packs: () => { renderPacks(); show('packs'); }, party: () => { renderParty(); show('party'); },
  locker: () => { renderLocker(); show('locker'); }, pass: () => { renderPass(); show('pass'); },
  friends: () => { show('friends'); window.renderFriends?.(); },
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
$('#start-daily').addEventListener('click', () => { const d = store.days[TODAY]; d ? showEnd(d.total, d.results, 'daily') : startDig('daily'); });
// burrow back up: the card steps aside, the groundhog climbs its tunnel and pops out on the snow
$('#burrow-up').addEventListener('click', () => {
  const kind = endKind;
  if (kind === 'daily' && store.days[TODAY]) { store.days[TODAY].up = true; save(); }
  SECTIONS.forEach(s => { $('#' + s).hidden = true; });
  $('#tabs').hidden = true;
  world.view = document.body.dataset.view = 'play';
  climbUp(() => setTimeout(() => (kind === 'party' && party.peer ? openTab('party') : home()), 700));
});
$('#start-practice').addEventListener('click', () => startDig('endless'));
$('#home-btn').addEventListener('click', home);

// ---------- calm mode: no flashing or shaking (also on when the device asks for reduced motion) ----------
const renderCalm = () => document.querySelectorAll('[data-calm]').forEach(b => { b.textContent = `Calm mode: ${SCENE_REDUCED ? 'on' : 'off'}`; b.setAttribute('aria-pressed', SCENE_REDUCED); });
document.addEventListener('click', e => {
  if (!e.target.closest('[data-calm]')) return;
  SCENE_REDUCED = !SCENE_REDUCED;
  try { localStorage.setItem('daily-digs:calm', SCENE_REDUCED ? '1' : '0'); } catch {}
  renderCalm(); toast(SCENE_REDUCED ? 'Calm mode on: no flashing or shaking.' : 'Calm mode off.');
});
renderCalm();

// ---------- admin sandbox: free coins, every costume, full pass, replay the daily ----------
if (ADMIN) {
  if ((store.admin || 0) < 2) { // v2: start with every costume to look them over
    store.admin = 2; store.coins = Math.max(store.coins, 99999);
    Object.keys(COSTUMES).forEach(id => { if (id !== 'groundhog') store.locker[id] ||= 1; });
    save();
  }
  const panel = document.createElement('details');
  panel.id = 'admin';
  panel.innerHTML = `<summary>Admin sandbox</summary><p>Separate save. Your real progress is untouched.</p>
    <button type="button" data-a="coins">+10,000 coins</button><button type="button" data-a="all">Unlock every costume</button>
    <button type="button" data-a="none">Empty the locker</button><button type="button" data-a="pass">Pass: 30-day streak</button>
    <button type="button" data-a="luck" id="luck-btn">Boosted luck: 1 minute</button><button type="button" data-a="unluck">Reset luck</button>
    <button type="button" data-a="replay">Replay today's dig</button><button type="button" data-a="wipe">Wipe sandbox</button>`;
  document.body.appendChild(panel);
  const ACT = {
    coins: () => { store.coins += 10000; },
    all: () => { Object.keys(COSTUMES).forEach(id => { if (id !== 'groundhog') store.locker[id] ||= 1; }); },
    none: () => { store.locker = {}; world.skin = store.skin = 'groundhog'; },
    pass: () => { store.bestStreak = 30; store.claimed = []; },
    replay: () => { delete store.days[TODAY]; },
    luck: () => { store.luckUntil = Date.now() + 60000; luckTick(); },
    unluck: () => { store.luckUntil = 0; luckTick(); },
  };
  // countdown on the button; box odds update live while it runs
  let luckT;
  function luckTick() {
    clearInterval(luckT);
    const tick = () => {
      const left = Math.ceil(((store.luckUntil || 0) - Date.now()) / 1000);
      $('#luck-btn').textContent = left > 0 ? `Luck x${LUCK}: ${left}s left` : 'Boosted luck: 1 minute';
      $('#luck-btn').classList.toggle('on', left > 0);
      if (!$('#locker').hidden) renderShop();
      if (left <= 0) clearInterval(luckT);
    };
    tick(); luckT = setInterval(tick, 1000);
  }
  luckTick();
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

// ---------- new version out: reload by itself on the menu (never mid-dig or in a party), no hard refresh needed ----------
const version = () => Promise.all(['game.js', 'judge.js', 'logic.js', 'style.css'].map(f =>
  fetch(f, { method: 'HEAD', cache: 'no-store' }).then(r => r.headers.get('etag')).catch(() => null))).then(v => (v.every(Boolean) ? v.join() : null));
let version0 = null;
version().then(v => { version0 = v; });
setInterval(async () => {
  const v = await version();
  if (v && version0 && v !== version0 && $('#play').hidden && $('#end').hidden && !party.peer) location.reload();
}, 120e3);
