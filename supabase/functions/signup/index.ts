// Makes a Daily Digs account with a username or an email, plus a password.
// Accounts are created already confirmed, so sign up never needs to send an email.
// Username accounts sign in as <name>@players.daily-digs.vercel.app, an address that never gets mail.
import { createClient } from 'npm:@supabase/supabase-js@2';

const USER_DOMAIN = 'players.daily-digs.vercel.app';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  let body: { id?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: 'Bad request' }); }
  const id = String(body.id ?? '').trim().toLowerCase(), password = String(body.password ?? '');
  const isEmail = id.includes('@');
  if (isEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id) || id.length > 80 || id.endsWith('@' + USER_DOMAIN) : !/^[a-z0-9_]{3,16}$/.test(id)) {
    return reply(400, { error: isEmail ? "That email doesn't look right." : 'Usernames are 3 to 16 letters, numbers or _.' });
  }
  if (password.length < 6 || password.length > 72) return reply(400, { error: 'Passwords need 6 to 72 characters.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await admin.auth.admin.createUser({
    email: isEmail ? id : `${id}@${USER_DOMAIN}`, password, email_confirm: true,
    user_metadata: isEmail ? {} : { username: id },
  });
  if (error) {
    const taken = /already|exists|registered/i.test(error.message);
    return reply(taken ? 409 : 400, {
      error: taken ? (isEmail ? 'That email already has an account. Sign in instead.' : 'That username is taken.') : error.message,
    });
  }
  return reply(200, { ok: true });
});
