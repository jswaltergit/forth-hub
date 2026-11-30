-- FORTH Hub: activity events, push subscriptions, what each person has seen.
-- functions/_lib/db.js creates the same tables on first use; keep the two in step.

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source      TEXT NOT NULL,            -- proposals | feedback | presentations
  type        TEXT NOT NULL,            -- e.g. viewed, client_signed, declined, completed
  title       TEXT NOT NULL,            -- "Proposal signed by client"
  subtitle    TEXT NOT NULL DEFAULT '', -- "Tysons · Brand Refresh"
  url         TEXT,                     -- where tapping it goes (the tool)
  share_url   TEXT,                     -- a client link to share, if there is one
  actor       TEXT,
  dedupe_key  TEXT UNIQUE,              -- the same key twice is stored once
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at);

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint    TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TEXT NOT NULL,
  last_ok_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_push_email ON push_subs(email);

CREATE TABLE IF NOT EXISTS seen (
  email        TEXT PRIMARY KEY,
  last_seen_id INTEGER NOT NULL DEFAULT 0
);
