// Home PC AI bridge for Daily Digs: lets the game (even on a Chromebook) use a big model running on a home PC.
//   game -> daily-digs.vercel.app/api/ai -> Cloudflare quick tunnel -> this bridge (127.0.0.1:8787) -> Ollama (127.0.0.1:11434)
// Only judge-shaped calls get through: short text in, at most 240 tokens of JSON out, rate limited.
// Needs: Ollama with the model pulled, cloudflared, and a key in %USERPROFILE%\dd-ai\key.txt whose sha256 is in ai_host.key_hash.
// Run: node bridge.js   (start-hidden.vbs runs it at login with no window)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');

const MODEL = process.env.DD_MODEL || 'qwen3.5:9b';
const PORT = 8787, OLLAMA = 'http://127.0.0.1:11434';
const SB = 'https://muxtzcunesktyaanhvcg.supabase.co', SB_KEY = 'sb_publishable_NvM_xPnRLMXOeF-Xcilznw_mWHqWDZD';
const KEY = fs.readFileSync(path.join(process.env.USERPROFILE || process.env.HOME, 'dd-ai', 'key.txt'), 'utf8').trim();
const CLOUDFLARED = process.env.CLOUDFLARED || 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe';
const log = (...a) => console.log(new Date().toISOString(), ...a);
// tunnel traffic also arrives from 127.0.0.1, so the admin endpoints check the key, not the address
const sha = t => crypto.createHash('sha256').update(String(t)).digest();
const isOwner = req => crypto.timingSafeEqual(sha(req.headers['x-dd-key'] || ''), sha(KEY));
// for the admin app: how the AI is doing
const stats = { since: Date.now(), asks: 0, cached: 0, fails: 0, ms: [] };

// ponytail: one global limit for everyone, per-IP limits if strangers ever hog it
let windowStart = Date.now(), used = 0, busy = 0;
const allow = () => {
  if (Date.now() - windowStart > 60000) { windowStart = Date.now(); used = 0; }
  return ++used <= 400 && busy < 16; // a full party answers at once; Ollama takes them in turn
};

// Same question, same answer (temperature 0): popular answers and surveys come back instantly for everyone after the first ask.
const memo = new Map(); // ponytail: in memory, oldest out first; a file if restarts ever make it slow
async function judge(b) {
  const key = b && !b.temp && JSON.stringify([b.system, b.text, b.schema, b.max]);
  stats.asks++;
  if (key && memo.has(key)) { stats.cached++; return [200, await memo.get(key)]; }
  const t0 = Date.now(), p = think(b).then(r => { stats.ms.push(Date.now() - t0); if (stats.ms.length > 100) stats.ms.shift(); if (r[0] !== 200) stats.fails++; return r; });
  if (!key) return p;
  const out = p.then(([code, o]) => { if (code !== 200) throw Object.assign(new Error(o.error), { code }); return o; });
  memo.set(key, out); out.catch(() => memo.delete(key)); // two people asking at once share one call; failures aren't kept
  if (memo.size > 5000) memo.delete(memo.keys().next().value);
  return out.then(o => [200, o], e => [e.code || 500, { error: e.message }]);
}
async function think(b) {
  const ok = b && typeof b.system === 'string' && typeof b.text === 'string' && b.schema && typeof b.schema === 'object'
    && b.system.length <= 3000 && b.text.length <= 1500 && JSON.stringify(b.schema).length <= 1000;
  if (!ok) return [400, { error: 'bad request' }];
  const r = await fetch(OLLAMA + '/api/chat', {
    method: 'POST', signal: AbortSignal.timeout(60000), // the first call loads the model: ~30 s cold, ~0.3 s warm
    body: JSON.stringify({
      model: MODEL, stream: false, think: false, format: b.schema, keep_alive: '30m',
      messages: [{ role: 'system', content: b.system }, { role: 'user', content: b.text }],
      options: { temperature: Math.min(1.2, Math.max(0, +b.temp || 0)), num_predict: Math.min(240, Math.max(1, b.max | 0 || 40)) },
    }),
  });
  if (!r.ok) return [502, { error: 'ollama ' + r.status }];
  const raw = (await r.json()).message?.content || '';
  try { return [200, JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1))]; }
  catch { return [200, Object.fromEntries([...raw.matchAll(/"(\w+)"\s*:\s*"([^"]*)"/g)].map(m => [m[1], m[2]]))]; }
}

// Ollama got closed or crashed: start it again (at most one try a minute)
let ollamaAt = 0;
function startOllama() {
  if (Date.now() - ollamaAt < 60000) return;
  ollamaAt = Date.now(); log('starting ollama');
  spawn('ollama', ['serve'], { windowsHide: true, stdio: 'ignore' }).on('error', e => log('ollama failed', e.message));
}

http.createServer((req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.url === '/admin/stats' && isOwner(req)) {
    const ms = [...stats.ms].sort((a, b) => a - b);
    return fetch(OLLAMA + '/api/ps', { signal: AbortSignal.timeout(3000) }).then(r => r.json(), () => null).then(ps => send(200, {
      model: MODEL, ollama: !!ps, loaded: !!ps?.models?.some(m => m.name.startsWith(MODEL)), tunnel: cur?.url || null,
      up: Math.round((Date.now() - stats.since) / 1000), asks: stats.asks, cached: stats.cached, fails: stats.fails,
      median: ms[ms.length >> 1] ?? null, slow: ms[Math.floor(ms.length * 0.9)] ?? null, busy, memo: memo.size }));
  }
  if (req.url === '/admin/restart' && req.method === 'POST' && isOwner(req)) { // start-hidden.vbs starts it again in 10 s
    send(200, { ok: true }); log('restart from admin app');
    return setTimeout(() => { cur?.cf.kill(); bye(); }, 200);
  }
  if (req.url !== '/judge') return send(404, { error: 'not found' });
  if (req.method === 'HEAD') return send(200, {}); // the tunnel health check: no model warm-up
  if (req.method === 'GET') { // someone opened the game: start loading the model now so their first answer is quick
    return fetch(OLLAMA + '/api/version', { signal: AbortSignal.timeout(3000) }).then(() => {
      fetch(OLLAMA + '/api/generate', { method: 'POST', body: JSON.stringify({ model: MODEL, keep_alive: '30m' }) }).catch(() => {});
      send(200, { ok: true, model: MODEL });
    }, () => { startOllama(); send(503, { ok: false, error: 'the AI is starting' }); });
  }
  if (req.method !== 'POST') return send(405, { error: 'method' });
  if (!allow()) return send(429, { error: 'busy' });
  let body = '';
  req.on('data', c => { body += c; if (body.length > 8000) req.destroy(); });
  req.on('end', async () => {
    busy++;
    try { const [code, out] = await judge(JSON.parse(body)); send(code, out); }
    catch (e) { send(500, { error: String(e.message || e) }); }
    finally { busy--; }
  });
}).listen(PORT, '127.0.0.1', () => log('bridge on', PORT, 'model', MODEL));

const publish = url => fetch(SB + '/rest/v1/rpc/set_ai_host', {
  method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: KEY, new_url: url }),
}).then(r => r.json()).then(ok => log('published', url, ok)).catch(e => log('publish failed', e.message));

// quick tunnel: free, no account, new URL each start. Restart it if it dies.
let cur = null; // { cf, url }
function tunnel() {
  const cf = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { windowsHide: true });
  cur = { cf, url: null };
  let found = false;
  const read = d => {
    const m = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !found) { found = true; cur.url = m[0]; publish(m[0]); }
  };
  cf.stdout.on('data', read); cf.stderr.on('data', read);
  cf.on('exit', code => { log('tunnel exited', code); publish(null); setTimeout(tunnel, 5000); });
}
tunnel();
// after sleep or a wifi drop the tunnel can look alive but be dead: check it from outside, restart it after 3 misses
let misses = 0;
setInterval(async () => {
  if (!cur?.url) return;
  const ok = await fetch(cur.url + '/judge', { method: 'HEAD', signal: AbortSignal.timeout(15000) }).then(r => r.ok).catch(() => false);
  misses = ok ? 0 : misses + 1;
  if (misses >= 3) { misses = 0; log('tunnel not answering, restarting'); cur.cf.kill(); }
}, 60e3);
// keep the URL fresh (get_ai_host ignores URLs older than a day)
setInterval(async () => {
  const r = await fetch(SB + '/rest/v1/rpc/get_ai_host', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).catch(() => null);
  if (r) publish(r);
}, 6 * 3600e3);
const bye = () => publish(null).finally(() => process.exit(0));
process.on('SIGINT', bye); process.on('SIGTERM', bye);
