-- Step 7: a client's request to delete their data, and when it was erased. Erasing
-- removes intake, notes, logs, check-ins, replies, photos, tests and plans; the file
-- row stays (stage history, consent record and payments for tax) without health data.

ALTER TABLE client_files ADD COLUMN delete_requested_at INTEGER;
ALTER TABLE client_files ADD COLUMN erased_at INTEGER;
