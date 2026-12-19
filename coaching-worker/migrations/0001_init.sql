-- The coaching database. Separate from fittrack-sync: the owner's personal data never
-- lives here. Clerk proves who someone is; these tables decide what they may see.

-- Everyone with access: the coach (owner) and their clients. id is the Clerk user ID.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('coach', 'client')),
  -- Set for clients: the one coach who may see their data.
  coach_id TEXT REFERENCES users (id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  created_at INTEGER NOT NULL,
  CHECK ((role = 'client') = (coach_id IS NOT NULL))
);

CREATE INDEX users_by_coach ON users (coach_id);

-- One-time invite links. Only a SHA-256 hash of the code is stored, so a database copy
-- can't be used to join. Valid until used, revoked or expired, and only for this email.
CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  coach_id TEXT NOT NULL REFERENCES users (id),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  -- Who used it. Not a foreign key: the invite is claimed just before that user row is created.
  used_by TEXT,
  revoked_at INTEGER
);

CREATE INDEX invites_by_coach ON invites (coach_id);

-- Who looked at or changed what, for the client's peace of mind and the DPDP Act.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  subject_id TEXT,
  detail TEXT
);

CREATE INDEX audit_by_subject ON audit_log (subject_id, at);
