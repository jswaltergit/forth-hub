// Creates the tables on first use, so a new database works without running
// migrations by hand. Must match migrations/0001_init.sql.

let ready = null;

const SQL = [
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, type TEXT NOT NULL,
    title TEXT NOT NULL, subtitle TEXT NOT NULL DEFAULT '', url TEXT, share_url TEXT,
    actor TEXT, dedupe_key TEXT UNIQUE, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at)`,
  `CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY, email TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
    user_agent TEXT, created_at TEXT NOT NULL, last_ok_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS idx_push_email ON push_subs(email)`,
  `CREATE TABLE IF NOT EXISTS seen (email TEXT PRIMARY KEY, last_seen_id INTEGER NOT NULL DEFAULT 0)`,
];

export function db(env) {
  if (!env.DB) throw new Error('The DB binding is missing (see wrangler.toml).');
  if (!ready) {
    ready = env.DB.batch(SQL.map((s) => env.DB.prepare(s)))
      .then(() => addColumns(env.DB))
      .catch((e) => { ready = null; throw e; });
  }
  return ready.then(() => env.DB);
}

// Columns added after the first release (migrations/0002_groups.sql).
async function addColumns(DB) {
  const { results } = await DB.prepare('PRAGMA table_info(events)').all();
  const have = new Set(results.map((c) => c.name));
  const add = [];
  if (!have.has('group_key')) add.push('ALTER TABLE events ADD COLUMN group_key TEXT');
  if (!have.has('count')) add.push('ALTER TABLE events ADD COLUMN count INTEGER NOT NULL DEFAULT 1');
  if (!have.has('pushed_at')) add.push('ALTER TABLE events ADD COLUMN pushed_at TEXT');
  add.push('CREATE INDEX IF NOT EXISTS idx_events_group ON events(group_key, id)');
  await DB.batch(add.map((q) => DB.prepare(q)));
}

export const now = () => new Date().toISOString();

// Unseen events per source for one person.
export async function unseenCounts(DB, email) {
  const row = await DB.prepare('SELECT last_seen_id FROM seen WHERE email = ?').bind(email).first();
  const since = row ? row.last_seen_id : 0;
  const { results } = await DB.prepare('SELECT source, COUNT(*) AS n FROM events WHERE id > ? GROUP BY source').bind(since).all();
  const counts = { proposals: 0, feedback: 0, presentations: 0, invoices: 0 };
  for (const r of results) counts[r.source] = r.n;
  return { since, counts, total: results.reduce((a, r) => a + r.n, 0) };
}
