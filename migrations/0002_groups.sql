-- Grouped events: a burst (five comments in ten minutes) is one item and one notification.
-- functions/_lib/db.js adds these columns on first use too.
ALTER TABLE events ADD COLUMN group_key TEXT;
ALTER TABLE events ADD COLUMN count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN pushed_at TEXT;
CREATE INDEX IF NOT EXISTS idx_events_group ON events(group_key, id);
