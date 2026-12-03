CREATE TABLE login_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX login_sessions_expiry ON login_sessions (expires_at);
--> statement-breakpoint
CREATE TABLE login_limits (
  address TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX login_limits_expiry ON login_limits (expires_at);
