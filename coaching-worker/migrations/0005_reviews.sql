-- Step 6: the coach's reply to a weekly or monthly check-in. Sealed like the check-in.
-- A check-in counts as reviewed when its reply is newer than its last submit, so a
-- client who re-sends an answered check-in puts it back in the coach's queue.

CREATE TABLE checkin_reviews (
  checkin_id TEXT PRIMARY KEY REFERENCES checkins (id),
  file_id TEXT NOT NULL REFERENCES client_files (id),
  sealed TEXT NOT NULL,
  reviewed_at INTEGER NOT NULL,
  coach_id TEXT NOT NULL
);

CREATE INDEX reviews_by_file ON checkin_reviews (file_id);
