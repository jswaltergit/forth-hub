import { checkLogin, sessionCookie, nameFor, isSecure, json } from '../_lib/auth.js';
import { tools } from '../_lib/sso.js';

export async function onRequestPost({ request, env }) {
  let body = {};
  try { body = await request.json(); } catch {}
  const email = await checkLogin(env, body.email, body.password);
  if (!email) {
    // A short pause makes guessing slow.
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: 'That email and password don’t match.' }, { status: 401 });
  }
  const origins = Object.fromEntries(Object.entries(tools(env)).map(([k, t]) => [k, new URL(t.base).origin]));
  return json(
    { email, name: nameFor(env, email), tools: origins },
    { headers: { 'set-cookie': await sessionCookie(env, email, isSecure(request)) } },
  );
}
