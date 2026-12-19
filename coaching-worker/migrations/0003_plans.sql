-- Step 4: training and nutrition plans. The coach edits a draft; Publish copies it into
-- a new numbered version, which is what the client sees. Versions are never changed.

CREATE TABLE plan_drafts (
  file_id TEXT NOT NULL REFERENCES client_files (id),
  kind TEXT NOT NULL CHECK (kind IN ('training', 'nutrition')),
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (file_id, kind)
);

CREATE TABLE plan_versions (
  file_id TEXT NOT NULL REFERENCES client_files (id),
  kind TEXT NOT NULL CHECK (kind IN ('training', 'nutrition')),
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  -- "What changed", shown to the client.
  note TEXT NOT NULL DEFAULT '',
  published_at INTEGER NOT NULL,
  author_id TEXT NOT NULL,
  PRIMARY KEY (file_id, kind, version)
);

-- The coach's reusable plans ("Fat loss, veg, 4 days gym").
CREATE TABLE plan_templates (
  id TEXT PRIMARY KEY,
  coach_id TEXT NOT NULL REFERENCES users (id),
  kind TEXT NOT NULL CHECK (kind IN ('training', 'nutrition')),
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX templates_by_coach ON plan_templates (coach_id, kind);
