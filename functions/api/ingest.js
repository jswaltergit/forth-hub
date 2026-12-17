// POST /api/ingest — the FORTH tools report events here.
// Authorization: Bearer <HUB_EVENT_KEY>. The same secret is set on each tool.
//
// Body: { source, type, title, subtitle?, url?, share_url?, actor?, dedupe_key?,
//         group_key?, title_many?, subtitle_many?, url_many? }
// An event whose dedupe_key was seen before is ignored (no second notification).
// Events with the same group_key less than 15 minutes apart become one item
// ("5 new comments", using title_many with {n}) and one notification, sent 20
// seconds after the first so a quick burst arrives as one.

import { db, now } from '../_lib/db.js';
import { json } from '../_lib/auth.js';
import { pushEvent } from '../_lib/notify.js';

const SOURCES = new Set(['proposals', 'feedback', 'presentations', 'invoices']);
const GROUP_MINUTES = 15;
const GROUP_WAIT_MS = 20000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const group = text(b.group_key, 200) || null;

  if (group) {
    const since = new Date(Date.now() - GROUP_MINUTES * 60000).toISOString();
    const prev = await DB.prepare('SELECT * FROM events WHERE group_key = ? AND created_at > ? ORDER BY id DESC LIMIT 1').bind(group, since).first();
    if (prev) {
      // Fold into the group: the newest version moves to the top of the feed and counts as new again.
      const n = (prev.count || 1) + 1;
      const many = (t) => text(t, 140).replace('{n}', String(n));
      const ins = await DB.prepare(
        `INSERT INTO events (source, type, title, subtitle, url, share_url, actor, dedupe_key, created_at, group_key, count, pushed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
      ).bind(event.source, event.type, many(b.title_many) || event.title, text(b.subtitle_many, 200) || event.subtitle,
        safeUrl(env, b.url_many) || event.url, event.share_url, event.actor, event.created_at, group, n, prev.pushed_at).run();
      await DB.prepare('DELETE FROM events WHERE id = ?').bind(prev.id).run();
      return json({ ok: true, id: ins.meta.last_row_id, grouped: n });
    }
  }

  const r = await DB.prepare(
    `INSERT OR IGNORE INTO events (source, type, title, subtitle, url, share_url, actor, dedupe_key, created_at, group_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(event.source, event.type, event.title, event.subtitle, event.url, event.share_url, event.actor, event.dedupe_key, event.created_at, group).run();

  if (!r.meta.changes) return json({ ok: true, duplicate: true });
  event.id = r.meta.last_row_id;

  if (!group) {
    waitUntil(pushEvent(env, DB, event).then(() => DB.prepare('UPDATE events SET pushed_at = ? WHERE id = ?').bind(now(), event.id).run()).catch((e) => console.error(e)));
  } else {
    // Wait briefly, then announce the group as it stands (it may have grown).
    waitUntil((async () => {
      await sleep(GROUP_WAIT_MS);
      const latest = await DB.prepare('SELECT * FROM events WHERE group_key = ? ORDER BY id DESC LIMIT 1').bind(group).first();
      if (!latest) return;
      await pushEvent(env, DB, latest);
      await DB.prepare('UPDATE events SET pushed_at = ? WHERE id = ?').bind(now(), latest.id).run();
    })().catch((e) => console.error(e)));
  }
  return json({ ok: true, id: event.id });
}
