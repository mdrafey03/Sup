-- Step 3: a client file for every person from their first enquiry, the pipeline,
-- consent, the intake form, private notes and payment records.

CREATE TABLE client_files (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES users (id),
  -- Set once the person joins with their invite; one account per file.
  user_id TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL CHECK (stage IN ('enquiry', 'counseling', 'payment', 'fitness_test', 'active', 'paused', 'ended')),
  stage_since INTEGER NOT NULL,
  -- A "yes" on the health safety check: doctor clearance before training.
  doctor_flag INTEGER NOT NULL DEFAULT 0,
  -- Last day the coaching is paid for, YYYY-MM-DD.
  paid_until TEXT,
  created_at INTEGER NOT NULL,
  -- When the file moved to Ended; data is deleted 12 months later.
  ended_at INTEGER
);

CREATE INDEX files_by_coach ON client_files (coach_id, stage);

CREATE TABLE stage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  at INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  actor_id TEXT NOT NULL
);

CREATE INDEX stage_events_by_file ON stage_events (file_id, at);

-- Every consent given, with the wording version and language; withdrawn_at once taken back.
CREATE TABLE consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  user_id TEXT NOT NULL,
  version TEXT NOT NULL,
  lang TEXT NOT NULL,
  coaching INTEGER NOT NULL,
  health INTEGER NOT NULL,
  photos INTEGER NOT NULL,
  adult INTEGER NOT NULL,
  at INTEGER NOT NULL,
  withdrawn_at INTEGER
);

CREATE INDEX consents_by_file ON consents (file_id, at);

-- Intake answers, sealed with a separate server key (AES-GCM) before they are stored.
CREATE TABLE intake (
  file_id TEXT PRIMARY KEY REFERENCES client_files (id),
  sealed TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL
);

-- The coach's private notes, sealed the same way.
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  sealed TEXT NOT NULL,
  at INTEGER NOT NULL,
  author_id TEXT NOT NULL
);

CREATE INDEX notes_by_file ON notes (file_id, at);

-- A record of payments made outside the app (UPI, bank, cash). No money moves here.
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  amount INTEGER NOT NULL,
  paid_on TEXT NOT NULL,
  method TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX payments_by_file ON payments (file_id, period_end);

-- Invites now belong to a client file, so the new account joins that file.
ALTER TABLE invites ADD COLUMN file_id TEXT REFERENCES client_files (id);
