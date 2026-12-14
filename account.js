// Accounts. Guests play with their save on this device only; an account keeps coins and skins
// on every device. Sign in with a username, an email, or Google. Backend: Supabase (auth plus one
// profiles row per player, see supabase/). Everything here stays off until BACKEND is filled in.
const BACKEND = { url: 'https://muxtzcunesktyaanhvcg.supabase.co', key: 'sb_publishable_NvM_xPnRLMXOeF-Xcilznw_mWHqWDZD', google: true };
const API = () => (window.NB ? location.origin + '/sb' : BACKEND.url); // /nb goes through our own site so filters only see daily-digs
const USER_DOMAIN = 'players.daily-digs.vercel.app'; // username accounts sign in as name@this; it never gets mail
const MERGE_KEY = 'daily-digs:merge'; // set while a guest signs in, so their skins come along

const acct = { sb: null, user: null, ready: false, timer: 0 };
const loginEmail = id => (id.includes('@') ? id : `${id}@${USER_DOMAIN}`);
const acctMsg = t => { $('#acct-msg').textContent = t; };

function renderAccount() {
  const on = !!acct.sb, user = acct.user;
  $('#acct-btn').hidden = !on;
  if (!on) return;
  const name = user ? acct.name || user.user_metadata?.username || user.email : ''; // a picked username beats the email
  $('#acct-btn').textContent = user ? name : 'Save skins'; // no account needed to play; signing in only keeps skins on every device
  $('#acct-in').hidden = !user; $('#acct-out').hidden = !!user;
  $('#acct-name').textContent = name;
  const up = $('#acct-form').dataset.mode === 'up';
  document.querySelectorAll('#acct-mode button').forEach(b => b.classList.toggle('on', (b.dataset.m === 'up') === up));
  $('#acct-go').textContent = up ? 'Make account' : 'Sign in';
  $('#acct-pw').autocomplete = up ? 'new-password' : 'current-password';
  $('#acct-google').hidden = !BACKEND.google;
  renderAcctNote();
}
// the locker says where your skins are kept
function renderAcctNote() {
  const el = $('#acct-note');
  el.hidden = !acct.sb;
  el.innerHTML = acct.user ? 'Your skins are saved to your account.'
    : 'Guest: these skins are only saved on this device. <button type="button" class="linkbtn" data-acct>Make an account</button> to keep them.';
}

// a guest who signs in keeps every costume they found, on top of what the account already has
function mergeGuest(cloud, guest) {
  for (const [k, n] of Object.entries(guest.locker || {})) cloud.locker = { ...cloud.locker, [k]: Math.max(cloud.locker?.[k] || 0, n) };
  return cloud;
}
async function pull() {
  const { data, error } = await acct.sb.from('profiles').select('save, username').eq('id', acct.user.id).single();
  if (error) { acctMsg(`Couldn't load your save (${error.message}). Playing on this device for now.`); return; }
  if (data.username) { acct.name = data.username; renderAccount(); }
  const merge = localStorage.getItem(MERGE_KEY); localStorage.removeItem(MERGE_KEY);
  const empty = !data.save || !Object.keys(data.save).length;
  if (empty) { acct.ready = true; postDaily(); claimMail(); return push(); } // brand new account: this device's progress moves in
  const cloud = merge ? mergeGuest(data.save, store) : data.save, text = JSON.stringify(cloud);
  if (text !== localStorage.getItem(SKEY)) {
    localStorage.setItem(SKEY, text);
    if (merge) await acct.sb.from('profiles').update({ save: cloud, updated_at: new Date().toISOString() }).eq('id', acct.user.id);
    return location.reload(); // simplest way to show the account's save everywhere at once
  }
  acct.ready = true; postDaily(); claimMail();
}
async function push() {
  clearTimeout(acct.timer); acct.timer = 0;
  if (!acct.user || !acct.ready) return;
  const { error } = await acct.sb.from('profiles').update({ save: store, updated_at: new Date().toISOString() }).eq('id', acct.user.id);
  if (error) acctMsg(`Couldn't save to your account (${error.message}).`);
}
// game.js calls this after every local save; batch them
window.onSave = () => { if (acct.user && acct.ready && !acct.timer) acct.timer = setTimeout(push, 1500); };
addEventListener('visibilitychange', () => { if (document.hidden && acct.timer) push(); if (!document.hidden && acct.ready) claimMail(); });

async function startAccounts() {
  if (!BACKEND || ADMIN || !window.supabase) return renderAccount(); // the admin sandbox never touches accounts
  // /nb reaches the backend through this site (see vercel.json) so school filters only see daily-digs
  acct.sb = supabase.createClient(API(), BACKEND.key);
  acct.sb.auth.onAuthStateChange((ev, session) => {
    const was = acct.user?.id; acct.user = session?.user || null;
    renderAccount();
    if (acct.user && acct.user.id !== was) setTimeout(pull); // outside the callback, as supabase-js asks
    if (!acct.user) { acct.ready = false; acct.name = null; }
    if (!$('#friends').hidden) renderFriends();
  });
  renderAccount();
}

function openAccount() { acctMsg(''); renderAccount(); show('account'); }
$('#acct-btn').addEventListener('click', openAccount);
document.addEventListener('click', e => { if (e.target.closest('[data-acct]')) openAccount(); });
$('#acct-mode').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  $('#acct-form').dataset.mode = b.dataset.m; acctMsg(''); renderAccount();
});
$('#acct-form').addEventListener('submit', async e => {
  e.preventDefault();
  const id = $('#acct-id').value.trim().toLowerCase(), password = $('#acct-pw').value, up = $('#acct-form').dataset.mode === 'up';
  $('#acct-go').disabled = true; acctMsg(up ? 'Making your account...' : 'Signing in...');
  try {
    if (up) {
      const r = await fetch(API() + '/functions/v1/signup', {
        method: 'POST', body: JSON.stringify({ id, password }),
        headers: { 'Content-Type': 'application/json', apikey: BACKEND.key, Authorization: `Bearer ${BACKEND.key}` },
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return acctMsg(j.error || 'Could not make the account. Try again.');
    }
    localStorage.setItem(MERGE_KEY, '1');
    const { error } = await acct.sb.auth.signInWithPassword({ email: loginEmail(id), password });
    if (error) { localStorage.removeItem(MERGE_KEY); return acctMsg(/invalid/i.test(error.message) ? 'Wrong username, email or password.' : error.message); }
    $('#acct-pw').value = ''; acctMsg(up ? 'Account made. Your skins are saved.' : 'Signed in.');
  } catch { acctMsg("Couldn't reach the account server. Check your connection."); }
  finally { $('#acct-go').disabled = false; }
});
$('#acct-google').addEventListener('click', () => {
  localStorage.setItem(MERGE_KEY, '1');
  acct.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
});
$('#acct-signout').addEventListener('click', async () => {
  await push(); await acct.sb.auth.signOut();
  // signing out leaves the account's save on this device as a guest copy, so nothing vanishes mid-game
  acctMsg('Signed out. You are playing as a guest.'); renderAccount();
});
// ---------- daily board and friends (accounts only; the board shows usernames and depths, never emails) ----------
const frMsg = t => { $('#fr-msg').textContent = t; };
let board = null; // today's, from the last fetch
// today's finished daily goes on the board (the server keeps only the first one per day)
async function postDaily() {
  const d = store.days[TODAY];
  if (!acct.user || !d || ADMIN) return;
  await acct.sb.rpc('submit_daily', { d: DAY, score: d.total });
  if (!$('#friends').hidden) renderFriends();
}
window.postDaily = postDaily;
const rankLine = b => (b.total == null ? '' : `#${b.rank} of ${b.count} today`);
// results screen: where today's dig ranks
window.endRank = async () => {
  if (!acct.user || ADMIN) return;
  await postDaily();
  const { data } = await acct.sb.rpc('daily_board', { d: DAY });
  if (!data || data.total == null) return;
  const beat = data.friends.filter(f => f.total != null && f.total < data.total).length, played = data.friends.filter(f => f.total != null).length;
  $('#end-rank').innerHTML = `${rankLine(data)}${played ? `. You beat ${beat} of ${played} friend${played > 1 ? 's' : ''}` : ''}. <button type="button" class="linkbtn" data-tab-go="friends">See the board</button>`;
  $('#end-rank').hidden = false;
};
document.addEventListener('click', e => { if (e.target.closest('[data-tab-go]')) openTab(e.target.closest('[data-tab-go]').dataset.tabGo); });
async function renderFriends() {
  const on = !!acct.user && !ADMIN;
  $('#fr-guest').hidden = on;
  if (!on) { $('#fr-pick').hidden = $('#fr-in').hidden = true; $('#fr-rank').textContent = ''; return; }
  const { data, error } = await acct.sb.rpc('daily_board', { d: DAY });
  if (error || !data) return frMsg(`Couldn't load the board (${error?.message || 'no answer'}).`);
  board = data;
  if (data.username && data.username !== acct.name) { acct.name = data.username; renderAccount(); }
  $('#fr-pick').hidden = !!data.username; $('#fr-in').hidden = !data.username;
  $('#fr-rank').textContent = rankLine(data);
  if (!data.username) return;
  const me = data.username, row = (n, t, i) => `<li class="${n === me ? 'me' : ''}"><span>${i + 1}. ${esc(n)}</span><b>${t == null ? '—' : `${t.toLocaleString()} m`}</b>`
    + `<small>${n === me ? 'you' : `<button type="button" class="linkbtn" data-unfriend="${esc(n)}" aria-label="Remove ${esc(n)}">remove</button>`}</small></li>`;
  const mine = [...data.friends, { name: me, total: data.total }].sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  $('#fr-board').innerHTML = mine.map((f, i) => row(f.name, f.total, i)).join('');
  $('#fr-top').innerHTML = data.top.slice(0, 20).map((f, i) => `<li class="${f.name === me ? 'me' : ''}"><span>${i + 1}. ${esc(f.name)}</span><b>${f.total.toLocaleString()} m</b><small></small></li>`).join('')
    || '<li><span>Nobody has dug today yet.</span></li>';
  $('#fr-me').textContent = `You're ${me}. ` + (data.total == null ? "Finish today's dig to get on the board." : `Today you dug ${data.total.toLocaleString()} m.`)
    + (data.friends.length ? '' : " Add a friend by their username below.");
}
window.renderFriends = renderFriends;
$('#fr-name').addEventListener('submit', async e => {
  e.preventDefault();
  const { data, error } = await acct.sb.rpc('set_username', { name: $('#fr-name-in').value });
  if (error || data) return frMsg(data || error.message);
  frMsg(''); postDaily(); renderFriends();
});
$('#fr-add').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#fr-add-in').value.trim(); if (!name) return;
  const { data, error } = await acct.sb.rpc('add_friend', { name });
  if (error || data) return frMsg(data || error.message);
  $('#fr-add-in').value = ''; frMsg(`Added ${name.toLowerCase()}.`); renderFriends();
});
$('#fr-board').addEventListener('click', async e => {
  const b = e.target.closest('[data-unfriend]'); if (!b) return;
  await acct.sb.rpc('remove_friend', { name: b.dataset.unfriend });
  frMsg(`Removed ${b.dataset.unfriend}.`); renderFriends();
});
// gifts from the admin app: picked up once, then saved like any other coins or skins
async function claimMail() {
  if (!acct.user || !acct.ready) return;
  const { data } = await acct.sb.rpc('claim_mail');
  if (!data?.length) return;
  const got = [];
  for (const m of data) {
    if (m.coins > 0) { store.coins = (store.coins || 0) + m.coins; got.push(`${m.coins} coins`); }
    if (m.skin && COSTUMES[m.skin]) { store.locker[m.skin] = (store.locker[m.skin] || 0) + 1; got.push(costumeName(m.skin)); }
    if (m.note) got.push(`"${m.note}"`);
  }
  save(); push();
  if (!$('#locker').hidden) renderLocker();
  toast(`Gift: ${got.join(', ')}`);
}
// "Wrong call?" reports go to the admin app; guests can send them too
window.reportCall = (prompt, answer, accepted, why) => acct.sb?.rpc('report_call', { prompt, answer, accepted, why: why || null }).then(() => {}, () => {});
startAccounts();
