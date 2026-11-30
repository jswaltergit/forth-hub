// GET /api/presentations — every presentation, grouped by client, newest first.
// Asks present.forth.agency server to server (/_hub/decks, HUB_EVENT_KEY).
import { json } from '../_lib/auth.js';
import { tools } from '../_lib/sso.js';

// "C5MI-Logo-Update-2026-11" → "2026-11", for sorting newest first.
const monthOf = (folder) => (folder.match(/(\d{4})-(\d{2})$/) || [])[0] || '';
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export async function onRequestGet({ env }) {
  const base = tools(env).presentations.base;
  if (!env.HUB_EVENT_KEY) return json({ error: 'Not set up yet.' }, { status: 501 });
  let data;
  try {
    const res = await fetch(`${base}/_hub/decks`, { headers: { authorization: `Bearer ${env.HUB_EVENT_KEY}` }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return json({ error: 'Presentations didn’t answer.' }, { status: 502 });
    data = await res.json();
  } catch {
    return json({ error: 'Couldn’t reach Presentations.' }, { status: 502 });
  }

  const groups = new Map();
  const group = (name) => {
    const k = key(name);
    if (!groups.has(k)) groups.set(k, { client: name, hub: null, decks: [] });
    return groups.get(k);
  };
  for (const d of data.decks || []) {
    const client = d.client || d.folder.split('-')[0];
    group(client).decks.push({
      folder: d.folder,
      title: d.project || d.folder,
      line: [d.stage && (/^v?\d+(\.\d+)*$/i.test(d.stage) ? `Version ${d.stage.replace(/^v/i, '')}` : d.stage), d.date].filter(Boolean).join(' · '),
      link: `${base}/${d.folder}/`,
      month: monthOf(d.folder),
    });
  }
  // A client page joins its client's group (matched by its client name or its folder name).
  for (const h of data.hubs || []) {
    const g = groups.get(key(h.client)) || groups.get(key(h.name)) || group(h.client || h.name);
    g.hub = { name: h.name, link: `${base}/${h.name}/` };
  }
  const clients = [...groups.values()].map((g) => {
    g.decks.sort((a, b) => b.month.localeCompare(a.month) || a.title.localeCompare(b.title));
    return g;
  });
  clients.sort((a, b) => ((b.decks[0] && b.decks[0].month) || '').localeCompare((a.decks[0] && a.decks[0].month) || '') || a.client.localeCompare(b.client));
  return json({ clients });
}
