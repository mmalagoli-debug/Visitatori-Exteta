CREATE TABLE visits (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  host TEXT NOT NULL,
  badge TEXT,
  plate TEXT,
  arrived_at TEXT NOT NULL,
  departed_at TEXT,
  arrived_by TEXT NOT NULL,
  departed_by TEXT,
  signature TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  consent_text TEXT NOT NULL,
  notice_lang TEXT NOT NULL,
  notice_hash TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX visits_arrival ON visits (arrived_at DESC);
