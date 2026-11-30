// Hub sign-in. Users and passwords come from the HUB_USERS secret, written as
// "email:password" pairs separated by commas, e.g.
//   jeff@forth.agency:long-password,chris@forth.agency:another-password
// First names come from the TEAM var in wrangler.toml.
// Sessions are HMAC-signed cookies keyed by SESSION_SECRET. They last 180 days,
// because the Hub lives on our own phones.

const COOKIE = 'fh_session';
const MAX_AGE = 60 * 60 * 24 * 180;

function users(env) {
  return String(env.HUB_USERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      const i = pair.indexOf(':');
      return { email: pair.slice(0, i).trim().toLowerCase(), password: pair.slice(i + 1) };
    })
    .filter((u) => u.email && u.password);
}

export function nameFor(env, email) {
  const entry = String(env.TEAM || '')
    .split(',')
    .map((s) => s.trim().split(':'))
    .find(([e]) => e && e.trim().toLowerCase() === email);
  return entry && entry[1] ? entry[1].trim() : email.split('@')[0];
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Compares two strings in constant time. Both sides are HMACed first so the
// lengths match and nothing leaks through timing.
async function safeEqual(a, b) {
  const k = 'compare';
  const [x, y] = await Promise.all([hmac(k, String(a)), hmac(k, String(b))]);
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return r === 0;
}

export async function checkLogin(env, email, password) {
  const e = String(email || '').trim().toLowerCase();
  const u = users(env).find((x) => x.email === e);
  if (!u) {
    await safeEqual('x', String(password || '')); // same work either way
    return null;
  }
  return (await safeEqual(u.password, String(password || ''))) ? u.email : null;
}

export async function sessionCookie(env, email, secure = true) {
  if (!env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `${email}|${exp}`;
  const sig = await hmac(env.SESSION_SECRET, payload);
  return `${COOKIE}=${btoa(payload)}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure = true) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

export async function currentUser(env, request) {
  const raw = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw || !env.SESSION_SECRET) return null;
  const [b64, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!b64 || !sig) return null;
  let payload;
  try { payload = atob(b64); } catch { return null; }
  const expected = await hmac(env.SESSION_SECRET, payload);
  if (!(await safeEqual(expected, sig))) return null;
  const [email, exp] = payload.split('|');
  if (Number(exp) < Date.now() / 1000) return null;
  // Someone taken out of HUB_USERS loses access straight away.
  if (!users(env).some((u) => u.email === email)) return null;
  return email;
}

export const isSecure = (request) => new URL(request.url).protocol === 'https:';

export const json = (data, init = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(init.headers || {}) },
  });
