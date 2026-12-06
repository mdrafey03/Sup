-- WHOOP connections. One row per person linked; tokens are AES-GCM encrypted by the
-- Worker before they are stored. `state` is set until the person approves on WHOOP.
CREATE TABLE whoop_links (
  id TEXT PRIMARY KEY,
  vault TEXT NOT NULL,
  state TEXT UNIQUE,
  name TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expires_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX whoop_links_by_vault ON whoop_links (vault);
