// POST /api/push/test — sends a test notification to the signed-in person's phones.
import { db } from '../../_lib/db.js';
import { json, nameFor } from '../../_lib/auth.js';
import { pushEvent } from '../../_lib/notify.js';

export async function onRequestPost({ env, data }) {
  const DB = await db(env);
  const r = await pushEvent(env, DB, {
    title: 'Notifications Are On',
    subtitle: `This is how Hub alerts will look on ${nameFor(env, data.email)}’s phone.`,
    url: '/',
  }, { onlyEmail: data.email });
  if (r.skipped) return json({ error: 'Notifications aren’t set up yet.' }, { status: 501 });
  if (!r.sent && !r.failed) return json({ error: 'This phone isn’t signed up for notifications yet.' }, { status: 409 });
  return json({ ok: !!r.sent, ...r });
}
