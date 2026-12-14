// Daily Digs admin window. Talks only to its own server (server.js), which holds the key.
const TOKEN = location.hash.slice(1);
history.replaceState(null, '', '/'); // keep the token out of sight
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const api = (p, body) => fetch(p, { method: 'POST', headers: { 'x-token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(r => { if (r.status === 403) { $('#app').hidden = true; $('#locked').hidden = false; throw new Error('expired'); } return r.json(); });
const call = async (fn, args = {}) => {
  const r = await api('/api/rpc', { fn, args });
  if (r.error || r.data?.error) throw new Error(r.error || r.data.error);
  return r.data;
};
const msg = (el, text, good) => { el.textContent = text; el.className = 'msg ' + (good ? 'good' : 'bad'); };
const ago = t => {
  if (!t) return 'never';
  const s = (Date.now() - new Date(t)) / 1000;
  return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
};
const SKINS = Object.entries(typeof COSTUME_ART === 'object' ? COSTUME_ART : {}).map(([id, c]) => [id, c.name]).sort((a, b) => a[1].localeCompare(b[1]));
$('#g-skin').innerHTML += SKINS.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('');

// ---------- tiles ----------
async function loadStats() {
  const s = await call('admin_stats');
  if (!s) return msg($('#p-msg'), "The database didn't accept the key. Is key.txt the one the AI bridge uses?");
  for (const k of ['accounts', 'named', 'today', 'mail', 'reports']) $('#t-' + k).textContent = s[k];
  $('#day').textContent = `Today is dig #${s.day}`;
}

// ---------- players ----------
let players = [];
async function find(q) {
  players = await call('admin_find', { q });
  $('#players').innerHTML = players.map((p, i) => `<tr class="${p.banned ? 'banned' : ''}" data-i="${i}">
    <td><b>${esc(p.username || '(no username)')}</b><br><span class="muted">${esc(p.email)}</span></td>
    <td class="n">${p.coins.toLocaleString()}</td><td class="n">${p.skins}</td><td class="n">${p.digs}</td><td class="n">${p.best_streak}</td>
    <td class="n">${p.today == null ? '–' : p.today.toLocaleString() + ' m'}</td><td>${ago(p.seen)}${p.waiting ? `<br><span class="muted">${p.waiting} gift(s) waiting</span>` : ''}</td>
    <td><div class="acts"><button data-a="give">Give</button><button data-a="rename">Rename</button>
      <button data-a="ban" class="${p.banned ? '' : 'danger'}">${p.banned ? 'Unban' : 'Ban'}</button><button data-a="reset" class="danger">Reset</button></div></td></tr>`).join('')
    || '<tr><td colspan="8" class="muted">Nobody found.</td></tr>';
}
$('#find').addEventListener('submit', e => { e.preventDefault(); find($('#f-q').value.trim()).catch(err => msg($('#p-msg'), err.message)); });
$('#players').addEventListener('click', async e => {
  const a = e.target.dataset.a; if (!a) return;
  const p = players[e.target.closest('tr').dataset.i], who = p.username || p.email;
  try {
    if (a === 'give') { $('#g-user').value = p.username || p.email; $('#g-coins').focus(); return; }
    let r;
    if (a === 'rename') {
      const name = prompt(`New username for ${who} (leave empty to make them pick one):`, p.username || '');
      if (name === null) return;
      r = await call('admin_rename', { uid: p.id, name });
    }
    if (a === 'ban') {
      if (!p.banned && !confirm(`Ban ${who}? They come off every leaderboard and can't get back on until you unban them.`)) return;
      r = await call('admin_ban', { uid: p.id, on_: !p.banned });
    }
    if (a === 'reset') {
      if (!confirm(`Reset ${who}? This wipes their coins, skins and dig history on every device. It can't be undone.`)) return;
      r = await call('admin_reset', { uid: p.id });
    }
    if (r) return msg($('#p-msg'), r);
    msg($('#p-msg'), `Done: ${a} ${who}.`, true);
    await Promise.all([find($('#f-q').value.trim()), loadStats()]);
  } catch (err) { msg($('#p-msg'), err.message); }
});

// ---------- give ----------
$('#give').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('#g-user').value.trim().toLowerCase(), coins = Math.max(0, Math.floor(+$('#g-coins').value || 0)), skin = $('#g-skin').value || null;
  try {
    // exact username or email only, so a typo never sends a gift to someone else
    const hit = (await call('admin_find', { q })).filter(p => (p.username || '').toLowerCase() === q || (p.email || '').toLowerCase() === q);
    if (!hit.length) return msg($('#g-msg'), `No player is called "${q}".`);
    const r = await call('admin_give', { uid: hit[0].id, coins, skin, note: $('#g-note').value.trim() || null });
    if (r) return msg($('#g-msg'), r);
    msg($('#g-msg'), `Sent to ${q}: ${[coins && `${coins} coins`, skin && SKINS.find(s => s[0] === skin)[1]].filter(Boolean).join(' and ')}.`, true);
    $('#g-coins').value = ''; $('#g-skin').value = ''; $('#g-note').value = '';
    loadStats();
  } catch (err) { msg($('#g-msg'), err.message); }
});

// ---------- AI ----------
async function loadAI() {
  const { local, live } = await api('/api/ai');
  const on = !!local?.loaded && live;
  $('#ai-dot').classList.toggle('on', on);
  $('#t-ai').textContent = on ? 'On' : 'Off';
  $('#ai-text').textContent = !local ? 'The bridge on this PC is not running. Players see "the judge is offline".'
    : !local.ollama ? 'Ollama is not running. The bridge is starting it.'
    : !live ? 'Running here, but players can\'t reach it yet (the tunnel is reconnecting).'
    : local.loaded ? `Online: ${local.model}` : `Online, model not loaded yet (the first answer takes ~30 s)`;
  $('#ai-stats').innerHTML = local ? [
    ['Typical answer', local.median == null ? '–' : `${local.median} ms`], ['Slowest 10%', local.slow == null ? '–' : `${local.slow} ms`],
    ['Asks since start', local.asks], ['Answered from memory', local.asks ? `${Math.round((local.cached / local.asks) * 100)}%` : '–'],
    ['Failed', local.fails], ['Judging right now', local.busy], ['Running for', ago(Date.now() - local.up * 1000).replace(' ago', '')],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('') : '';
}
$('#ai-restart').addEventListener('click', async () => {
  $('#ai-restart').disabled = true;
  const r = await api('/api/ai/restart').catch(() => ({}));
  msg($('#ai-msg'), r.ok ? 'Restarting. It comes back in about 15 seconds.' : 'The bridge did not answer. If it stays off, restart the PC.', r.ok);
  setTimeout(() => { $('#ai-restart').disabled = false; loadAI(); }, 15000);
});

// ---------- reports ----------
async function loadReports() {
  const list = await call('admin_reports');
  $('#reports').innerHTML = list.map(r => `<div class="report"><span>${esc(r.prompt)}: <b>${esc(r.answer)}</b>
    <span class="muted">(judge said ${r.accepted ? 'yes' : 'no'}, ${ago(r.at)})</span></span>
    <span class="why">${r.why ? esc(r.why) : ''}</span><button data-done="${r.id}">Done</button></div>`).join('')
    || '<p class="muted">No reports. Nice.</p>';
}
$('#reports').addEventListener('click', async e => {
  const id = e.target.dataset.done; if (!id) return;
  await call('admin_report_done', { rid: +id }); loadReports(); loadStats();
});

const refresh = () => Promise.all([loadStats(), loadAI(), loadReports()]).catch(() => {});
refresh(); find('').catch(() => {});
setInterval(refresh, 30000);
setInterval(() => api('/api/ping').catch(() => {}), 15000);
