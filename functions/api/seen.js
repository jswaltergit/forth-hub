// POST /api/seen { id } — everything up to this event has been seen.
import { db } from '../_lib/db.js';
import { json } from '../_lib/auth.js';

export async function onRequestPost({ env, data, request }) {
  let b = {};
  try { b = await request.json(); } catch {}
  const id = Math.floor(Number(b.id) || 0);
  if (id < 1) return json({ error: 'id is required.' }, { status: 400 });
  const DB = await db(env);
  await DB.prepare(
    `INSERT INTO seen (email, last_seen_id) VALUES (?, ?)
     ON CONFLICT(email) DO UPDATE SET last_seen_id = MAX(last_seen_id, excluded.last_seen_id)`
  ).bind(data.email, id).run();
  return json({ ok: true });
}
