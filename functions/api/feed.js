// GET /api/feed — recent activity, plus what's new for the signed-in person.
import { db, unseenCounts } from '../_lib/db.js';
import { json } from '../_lib/auth.js';

export async function onRequestGet({ env, data, request }) {
  const DB = await db(env);
  const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get('limit')) || 40, 1), 100);
  const { results } = await DB.prepare(
    'SELECT id, source, type, title, subtitle, url, share_url, created_at FROM events ORDER BY id DESC LIMIT ?'
  ).bind(limit).all();
  const { since, counts, total } = await unseenCounts(DB, data.email);
  return json({ events: results, lastSeenId: since, counts, unseen: total });
}
