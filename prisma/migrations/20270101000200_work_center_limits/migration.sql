-- Fixed number of counters. Never store client tokens, IP addresses or body data.
CREATE TABLE work_center.throttle (
  bucket text PRIMARY KEY,
  minute timestamptz NOT NULL,
  used integer NOT NULL
);
ALTER TABLE work_center.throttle ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON work_center.throttle FROM PUBLIC;
