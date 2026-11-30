// POST /api/ingest — the FORTH tools report events here.
// Authorization: Bearer <HUB_EVENT_KEY>. The same secret is set on each tool.
//
// Body: { source, type, title, subtitle?, url?, share_url?, actor?, dedupe_key? }
// An event whose dedupe_key was seen before is ignored (no second notification).

import { db, now } from '../_lib/db.js';
import { json } from '../_lib/auth.js';
import { pushEvent } from '../_lib/notify.js';

const SOURCES = new Set(['proposals', 'feedback', 'presentations']);

async function keyMatches(env, given) {
  if (!env.HUB_EVENT_KEY || !given) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('ingest'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [a, b] = await Promise.all([given, env.HUB_EVENT_KEY].map(async (s) => new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(s)))));
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Links must point at FORTH's own sites (or localhost when developing).
function safeUrl(env, v) {
  if (!v) return null;
  try {
    const u = new URL(String(v));
    const forth = u.protocol === 'https:' && (u.hostname === 'forth.agency' || u.hostname.endsWith('.forth.agency'));
    const local = env.DEV_ALLOW_LOCALHOST === '1' && u.hostname === 'localhost';
    return forth || local ? u.toString() : null;
  } catch { return null; }
}

export async function onRequestPost({ request, env, waitUntil }) {
  const auth = request.headers.get('authorization') || '';
  if (!(await keyMatches(env, auth.replace(/^Bearer\s+/i, '')))) return json({ error: 'Not allowed.' }, { status: 401 });

  let b = {};
  try { b = await request.json(); } catch {}
  const source = text(b.source, 20);
  const type = text(b.type, 40);
  const title = text(b.title, 140);
  if (!SOURCES.has(source) || !type || !title) return json({ error: 'source, type and title are required.' }, { status: 400 });

  const event = {
    source, type, title,
    subtitle: text(b.subtitle, 200),
    url: safeUrl(env, b.url),
    share_url: safeUrl(env, b.share_url),
    actor: text(b.actor, 200) || null,
    dedupe_key: text(b.dedupe_key, 200) || null,
    created_at: now(),
  };

  const DB = await db(env);
  const r = await DB.prepare(
    `INSERT OR IGNORE INTO events (source, type, title, subtitle, url, share_url, actor, dedupe_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(event.source, event.type, event.title, event.subtitle, event.url, event.share_url, event.actor, event.dedupe_key, event.created_at).run();

  if (!r.meta.changes) return json({ ok: true, duplicate: true });
  event.id = r.meta.last_row_id;
  waitUntil(pushEvent(env, DB, event).catch((e) => console.error(e)));
  return json({ ok: true, id: event.id });
}
