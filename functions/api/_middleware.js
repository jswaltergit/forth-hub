import { currentUser, json } from '../_lib/auth.js';

// Every /api route needs a signed-in user, except signing in and the tools'
// event ingest (which checks its own key).
const OPEN = new Set(['/api/login', '/api/ingest']);

export async function onRequest(context) {
  const { request, env, data } = context;
  const path = new URL(request.url).pathname;
  if (!OPEN.has(path)) {
    const email = await currentUser(env, request);
    if (!email) return json({ error: 'Please sign in.' }, { status: 401 });
    data.email = email;
  }
  return context.next();
}
