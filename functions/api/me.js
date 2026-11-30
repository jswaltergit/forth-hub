import { nameFor, json } from '../_lib/auth.js';
import { tools } from '../_lib/sso.js';

export async function onRequestGet({ env, data }) {
  const origins = Object.fromEntries(Object.entries(tools(env)).map(([k, t]) => [k, new URL(t.base).origin]));
  return json({ email: data.email, name: nameFor(env, data.email), tools: origins });
}
