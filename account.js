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
  const name = user ? user.user_metadata?.username || user.email : '';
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
  const { data, error } = await acct.sb.from('profiles').select('save').eq('id', acct.user.id).single();
  if (error) { acctMsg(`Couldn't load your save (${error.message}). Playing on this device for now.`); return; }
  const merge = localStorage.getItem(MERGE_KEY); localStorage.removeItem(MERGE_KEY);
  const empty = !data.save || !Object.keys(data.save).length;
  if (empty) { acct.ready = true; return push(); } // brand new account: this device's progress moves in
  const cloud = merge ? mergeGuest(data.save, store) : data.save, text = JSON.stringify(cloud);
  if (text !== localStorage.getItem(SKEY)) {
    localStorage.setItem(SKEY, text);
    if (merge) await acct.sb.from('profiles').update({ save: cloud, updated_at: new Date().toISOString() }).eq('id', acct.user.id);
    return location.reload(); // simplest way to show the account's save everywhere at once
  }
  acct.ready = true;
}
async function push() {
  clearTimeout(acct.timer); acct.timer = 0;
  if (!acct.user || !acct.ready) return;
  const { error } = await acct.sb.from('profiles').update({ save: store, updated_at: new Date().toISOString() }).eq('id', acct.user.id);
  if (error) acctMsg(`Couldn't save to your account (${error.message}).`);
}
// game.js calls this after every local save; batch them
window.onSave = () => { if (acct.user && acct.ready && !acct.timer) acct.timer = setTimeout(push, 1500); };
addEventListener('visibilitychange', () => { if (document.hidden && acct.timer) push(); });

async function startAccounts() {
  if (!BACKEND || ADMIN || !window.supabase) return renderAccount(); // the admin sandbox never touches accounts
  // /nb reaches the backend through this site (see vercel.json) so school filters only see daily-digs
  acct.sb = supabase.createClient(API(), BACKEND.key);
  acct.sb.auth.onAuthStateChange((ev, session) => {
    const was = acct.user?.id; acct.user = session?.user || null;
    renderAccount();
    if (acct.user && acct.user.id !== was) setTimeout(pull); // outside the callback, as supabase-js asks
    if (!acct.user) acct.ready = false;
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
startAccounts();
