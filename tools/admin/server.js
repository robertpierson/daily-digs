// Daily Digs admin app: a small server on the owner's PC that opens its own Edge window.
//   Edge window (this folder's app.html) -> this server (127.0.0.1 only) -> Supabase admin_* functions and the home AI bridge
// The secret is %USERPROFILE%\dd-ai\key.txt (the same one the AI bridge uses). It stays in this process: the window
// gets a fresh random token each launch instead, and the server quits a minute after the window closes.
// Run: node server.js   (start-admin.vbs does this with no console window; the desktop icon runs that)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');

const HOME = process.env.USERPROFILE || process.env.HOME;
const KEY = fs.readFileSync(path.join(HOME, 'dd-ai', 'key.txt'), 'utf8').trim();
const SB = 'https://muxtzcunesktyaanhvcg.supabase.co', SB_KEY = 'sb_publishable_NvM_xPnRLMXOeF-Xcilznw_mWHqWDZD';
const BRIDGE = 'http://127.0.0.1:8787', SITE = 'https://daily-digs.vercel.app';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TOKEN = crypto.randomBytes(24).toString('hex');
const RPCS = new Set(['admin_stats', 'admin_find', 'admin_give', 'admin_ban', 'admin_rename', 'admin_reset', 'admin_reports', 'admin_report_done']);
const FILES = { // the only files it serves
  '/': ['app.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'],
  '/costumes.js': ['../../costumes.js', 'text/javascript'], // skin names for the gift picker
};
const sha = t => crypto.createHash('sha256').update(String(t)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

const rpc = (fn, args) => fetch(`${SB}/rest/v1/rpc/${fn}`, {
  method: 'POST', signal: AbortSignal.timeout(15000),
  headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: KEY, ...args }),
}).then(async r => (r.ok ? r.json() : { error: (await r.json().catch(() => ({}))).message || `database ${r.status}` }));
const bridge = (p, method = 'GET') => fetch(BRIDGE + p, { method, headers: { 'x-dd-key': KEY }, signal: AbortSignal.timeout(5000) })
  .then(r => r.json()).catch(() => null);

let lastPing = Date.now(), port = 0;
const server = http.createServer((req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, {
      'Content-Type': type, 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
    });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  // only this machine, only by this address (blocks websites that rename themselves to 127.0.0.1)
  if (req.headers.host !== `127.0.0.1:${port}`) return send(403, { error: 'no' });
  const file = req.method === 'GET' && FILES[req.url.split('?')[0]];
  if (file) return send(200, fs.readFileSync(path.join(__dirname, file[0]), 'utf8'), file[1]);
  if (!req.url.startsWith('/api/') || req.method !== 'POST' || !same(req.headers['x-token'] || '', TOKEN)) return send(403, { error: 'no' });
  let body = '';
  req.on('data', c => { body += c; if (body.length > 10000) req.destroy(); });
  req.on('end', async () => {
    try {
      const b = body ? JSON.parse(body) : {};
      lastPing = Date.now();
      if (req.url === '/api/ping') return send(200, { ok: true });
      if (req.url === '/api/rpc') {
        if (!RPCS.has(b.fn) || typeof b.args !== 'object') return send(400, { error: 'unknown action' });
        const { key, ...args } = b.args || {}; // the page never supplies the key
        return send(200, { data: await rpc(b.fn, args) });
      }
      if (req.url === '/api/ai') {
        const [local, live] = await Promise.all([bridge('/admin/stats'),
          fetch(SITE + '/api/ai', { signal: AbortSignal.timeout(10000) }).then(r => r.ok).catch(() => false)]);
        return send(200, { local, live });
      }
      if (req.url === '/api/ai/restart') return send(200, { ok: !!(await bridge('/admin/restart', 'POST')) });
      send(404, { error: 'not found' });
    } catch (e) { send(500, { error: String(e.message || e) }); }
  });
});

server.listen(0, '127.0.0.1', () => {
  port = server.address().port;
  const url = `http://127.0.0.1:${port}/#${TOKEN}`; // after #, so it never travels in a request
  if (process.argv.includes('--no-window')) return console.log(url); // for testing
  spawn(EDGE, [`--app=${url}`, `--user-data-dir=${path.join(HOME, 'dd-ai', 'admin-window')}`, '--no-first-run', '--window-size=1200,850'],
    { detached: true, stdio: 'ignore' }).unref();
});
// the window pings every 15 s; once it's gone (or never came), stop
setInterval(() => { if (Date.now() - lastPing > 60000) process.exit(0); }, 10000);
