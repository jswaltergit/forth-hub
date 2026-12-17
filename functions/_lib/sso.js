// Single sign-on from the Hub into the FORTH tools.
//
// The Hub hands the tool a one-time pass in the link:
//   <tool>/<sso path>?t=<pass>&next=<path in the tool>
// pass = base64url(JSON {e: email, t: tool, x: expiry (unix s), n: nonce}) + "." + signature
// signature = HMAC-SHA256(HUB_EVENT_KEY, "sso." + payload), base64url
//
// Each tool checks the signature, that the pass is for that tool, that it hasn't
// expired (60 seconds) and that its nonce hasn't been used, then signs the person
// in with its own normal session.

const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const PASS_SECONDS = 60;

export function tools(env) {
  return {
    proposals: { base: env.PROPOSALS_URL || 'https://proposals.forth.agency', sso: '/hub-sso', home: '/admin/' },
    feedback: { base: env.FEEDBACK_URL || 'https://feedback.forth.agency', sso: '/auth/hub', home: '/' },
    presentations: { base: env.PRESENT_URL || 'https://present.forth.agency', sso: '/_hub/sso', home: '/new' },
    invoices: { base: env.INVOICES_URL || 'https://invoices.forth.agency', sso: '/hub-sso', home: '/admin/' },
  };
}

export async function makePass(env, email, tool) {
  if (!env.HUB_EVENT_KEY) throw new Error('HUB_EVENT_KEY is not set');
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const payload = b64url(enc.encode(JSON.stringify({ e: email, t: tool, x: Math.floor(Date.now() / 1000) + PASS_SECONDS, n: nonce })));
  const key = await crypto.subtle.importKey('raw', enc.encode(env.HUB_EVENT_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('sso.' + payload));
  return `${payload}.${b64url(sig)}`;
}

// A path inside the tool: must start with one "/", nothing that could leave the site.
export function safeNext(next, fallback) {
  const s = String(next || '');
  return /^\/(?![\/\\])[^\s]*$/.test(s) && s.length < 500 ? s : fallback;
}
