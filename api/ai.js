// /api/ai: passes judge calls to the home PC's AI bridge (tools/home-ai/bridge.js) through its Cloudflare tunnel.
// The tunnel URL changes when the PC restarts, so the bridge posts it to Supabase and we look it up here.
// GET -> { ok, model } when the PC is on. POST { system, text, schema, max } -> the model's JSON.
const SB = 'https://muxtzcunesktyaanhvcg.supabase.co', KEY = 'sb_publishable_NvM_xPnRLMXOeF-Xcilznw_mWHqWDZD';
let host = null, at = 0;
async function getHost(fresh) {
  if (!fresh && Date.now() - at < 60000) return host;
  const r = await fetch(SB + '/rest/v1/rpc/get_ai_host', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' });
  host = r.ok ? await r.json() : null; at = Date.now();
  return host;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const call = async fresh => {
    const h = await getHost(fresh);
    if (!h) return null;
    return fetch(h + '/judge', { method: req.method, signal: AbortSignal.timeout(9000),
      headers: { 'Content-Type': 'application/json' }, body: req.method === 'POST' ? JSON.stringify(req.body || {}) : undefined });
  };
  let r = await call(false).catch(() => null);
  if (!r || r.status >= 502) r = await call(true).catch(() => null); // tunnel moved: look it up again
  if (!r || r.status >= 502) return res.status(503).json({ ok: false, error: 'home PC is off' });
  res.status(r.status).setHeader('Content-Type', 'application/json');
  res.send(await r.text());
};
