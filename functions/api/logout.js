import { clearCookie, isSecure, json } from '../_lib/auth.js';

export async function onRequestPost({ request }) {
  return json({ ok: true }, { headers: { 'set-cookie': clearCookie(isSecure(request)) } });
}
