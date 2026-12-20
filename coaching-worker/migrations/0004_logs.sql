-- Step 5: the client's daily logs, weekly and monthly check-ins, progress photos and
-- fitness tests. Logs and check-ins are sealed (AES-GCM) like the intake; photo bytes are
-- sealed and kept in KV, with only their details here.

CREATE TABLE daily_logs (
  file_id TEXT NOT NULL REFERENCES client_files (id),
  -- The client's local date, YYYY-MM-DD.
  date TEXT NOT NULL,
  sealed TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (file_id, date)
);

CREATE TABLE checkins (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  kind TEXT NOT NULL CHECK (kind IN ('weekly', 'monthly')),
  -- First day of the week or 4-week block the check-in covers.
  period_start TEXT NOT NULL,
  sealed TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  UNIQUE (file_id, kind, period_start)
);

CREATE INDEX checkins_by_file ON checkins (file_id, submitted_at);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  slot TEXT NOT NULL CHECK (slot IN ('front', 'side', 'back', 'face')),
  taken_on TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX photos_by_file ON photos (file_id, taken_on);

CREATE TABLE fitness_tests (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES client_files (id),
  date TEXT NOT NULL,
  -- JSON list of { name, result, unit }.
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  author_id TEXT NOT NULL
);

CREATE INDEX tests_by_file ON fitness_tests (file_id, date);

-- When check-ins are due: weekly on this weekday (0 = Sunday), monthly every 4 weeks
-- counted from monthly_anchor (YYYY-MM-DD; defaults to the plan start).
ALTER TABLE client_files ADD COLUMN checkin_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_files ADD COLUMN monthly_anchor TEXT;
