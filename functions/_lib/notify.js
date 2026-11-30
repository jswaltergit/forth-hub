import { sendPush } from './webpush.js';
import { now, unseenCounts } from './db.js';

// Sends an event to every phone that has turned on notifications.
// Each phone's app-icon badge shows that person's unseen count.
export async function pushEvent(env, DB, event, { onlyEmail = null } = {}) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return { skipped: 'no VAPID keys' };
  const q = onlyEmail
    ? DB.prepare('SELECT * FROM push_subs WHERE email = ?').bind(onlyEmail)
    : DB.prepare('SELECT * FROM push_subs');
  const { results: subs } = await q.all();
  const badges = {};
  for (const email of new Set(subs.map((s) => s.email))) badges[email] = (await unseenCounts(DB, email)).total;

  const outcome = { sent: 0, gone: 0, failed: 0 };
  await Promise.all(subs.map(async (sub) => {
    const payload = {
      title: event.title,
      body: event.subtitle || '',
      url: event.url || '/',
      tag: event.group_key ? `group-${event.group_key}` : event.id ? `event-${event.id}` : undefined,
      badge: badges[sub.email] || 0,
    };
    try {
      const r = await sendPush(env, sub, payload);
      if (r.ok) {
        outcome.sent++;
        await DB.prepare('UPDATE push_subs SET last_ok_at = ? WHERE endpoint = ?').bind(now(), sub.endpoint).run();
      } else if (r.gone) {
        outcome.gone++;
        await DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(sub.endpoint).run();
      } else {
        outcome.failed++;
        console.error('push failed', r.error);
      }
    } catch (e) {
      outcome.failed++;
      console.error('push error', e);
    }
  }));
  return outcome;
}
