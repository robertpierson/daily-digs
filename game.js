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

function show(id) { ['home', 'play', 'end'].forEach(s => { $('#' + s).hidden = s !== id; }); }
$('#daynum').textContent = `#${DAY}`;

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
  save();
  showEnd(total, results, mode === 'daily');
}

function showEnd(total, res, daily) {
  show('end');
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

$('#start-daily').addEventListener('click', () => startDig('daily'));
$('#start-practice').addEventListener('click', () => startDig('endless'));
$('#again').addEventListener('click', () => startDig('endless'));
$('#home-btn').addEventListener('click', home);

home();
