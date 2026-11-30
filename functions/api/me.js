import { nameFor, json } from '../_lib/auth.js';

export async function onRequestGet({ env, data }) {
  return json({ email: data.email, name: nameFor(env, data.email) });
}
