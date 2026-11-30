// GET /go/<tool>?next=/path — opens a FORTH tool already signed in.
// Not signed in to the Hub (or SSO not set up): open the tool normally.
import { currentUser } from '../_lib/auth.js';
import { makePass, safeNext, tools } from '../_lib/sso.js';

export async function onRequestGet({ request, env, params }) {
  const tool = tools(env)[params.tool];
  if (!tool) return new Response('Not found', { status: 404 });
  const next = safeNext(new URL(request.url).searchParams.get('next'), tool.home);
  const email = await currentUser(env, request);

  let location = tool.base + next;
  // Only tools that have been updated to accept a pass (SSO_TOOLS in wrangler.toml).
  const ready = String(env.SSO_TOOLS || '').split(',').map((x) => x.trim()).includes(params.tool);
  if (email && env.HUB_EVENT_KEY && ready) {
    const pass = await makePass(env, email, params.tool);
    location = `${tool.base}${tool.sso}?t=${encodeURIComponent(pass)}&next=${encodeURIComponent(next)}`;
  }
  return new Response(null, {
    status: 302,
    headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
