-- #JT-WORK-CENTER-3. The server resolves attachments through a job's image list.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE work_center.evidence (
  path text PRIMARY KEY CHECK (length(path) > 0),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 2097152),
  created timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE work_center.evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON work_center.evidence FROM PUBLIC;
COMMIT;
