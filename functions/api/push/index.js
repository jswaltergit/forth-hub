// /api/push — this phone's notification subscription.
//   GET    → { publicKey }               the key the phone subscribes with
//   POST   { subscription }              save (or refresh) this phone
//   DELETE { endpoint }                  forget this phone
import { db, now } from '../../_lib/db.js';
import { json } from '../../_lib/auth.js';

const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export async function onRequestGet({ env }) {
  if (!env.VAPID_PUBLIC_KEY) return json({ error: 'Notifications aren’t set up yet.' }, { status: 501 });
  return json({ publicKey: env.VAPID_PUBLIC_KEY });
}

export async function onRequestPost({ env, data, request }) {
  let b = {};
  try { b = await request.json(); } catch {}
  const s = b.subscription || {};
  let endpoint;
  try { endpoint = new URL(String(s.endpoint)); } catch {}
  const p256dh = s.keys && String(s.keys.p256dh || '');
  const auth = s.keys && String(s.keys.auth || '');
  if (!endpoint || endpoint.protocol !== 'https:' || !PUSH_HOSTS.test(endpoint.hostname) || !p256dh || !auth || p256dh.length > 200 || auth.length > 64) {
    return json({ error: 'That isn’t a valid push subscription.' }, { status: 400 });
  }
  const DB = await db(env);
  await DB.prepare(
    `INSERT INTO push_subs (endpoint, email, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`
  ).bind(endpoint.toString(), data.email, p256dh, auth, (request.headers.get('user-agent') || '').slice(0, 300), now()).run();
  return json({ ok: true });
}

export async function onRequestDelete({ env, data, request }) {
  let b = {};
  try { b = await request.json(); } catch {}
  const DB = await db(env);
  await DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND email = ?').bind(String(b.endpoint || ''), data.email).run();
  return json({ ok: true });
}
