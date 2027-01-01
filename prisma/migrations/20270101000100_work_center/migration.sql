-- #JT-WORK-CENTER-3. Only the trusted application database role accesses this
-- schema. No PostgREST exposure or client SELECT policies, even for notices.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE SCHEMA work_center;
REVOKE ALL ON SCHEMA work_center FROM PUBLIC;

-- The queued row and its first event are committed together. Multiple intake
-- channels can retry a request without creating more work.
CREATE TABLE work_center.job (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('team','owner','oracle')),
  request_key uuid NOT NULL,
  fingerprint text NOT NULL,
  UNIQUE (source, request_key),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  kind text NOT NULL CHECK (kind IN ('bug','feature','other')),
  system text NOT NULL CHECK (system IN ('dashboard','web','event','mobile','other')),
  note text NOT NULL CHECK (length(note) BETWEEN 1 AND 6000),
  images text[] NOT NULL CHECK (cardinality(images) <= 3),
  urgent boolean NOT NULL,
  prioritized boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN
    ('queued','active','decision','completed','failed','paused','cancelled')),
  version integer NOT NULL DEFAULT 1,
  created timestamptz NOT NULL DEFAULT now(),
  updated timestamptz NOT NULL DEFAULT now(),
  summary text NOT NULL DEFAULT '' CHECK (length(summary) <= 300),
  checkpoint text NOT NULL DEFAULT '',
  worker text,
  lease_digest text,
  lease_until timestamptz,
  recovering boolean NOT NULL DEFAULT false,
  proposal jsonb,
  decision_until timestamptz,
  approval jsonb,
  CHECK ((state = 'decision') = (proposal IS NOT NULL)),
  CHECK ((state = 'decision') = (decision_until IS NOT NULL)),
  CHECK ((state = 'active') = (lease_digest IS NOT NULL)),
  CHECK ((state = 'active') = (lease_until IS NOT NULL)),
  CHECK ((state = 'active') = (worker IS NOT NULL)),
  CHECK (approval IS NULL OR state IN ('queued','active'))
);
CREATE UNIQUE INDEX one_active_per_system ON work_center.job(system) WHERE state='active';
CREATE INDEX ready_jobs ON work_center.job(urgent DESC,created,id) WHERE state='queued';
CREATE INDEX recent_jobs ON work_center.job(updated DESC,id DESC);
CREATE INDEX team_jobs ON work_center.job(updated DESC,id DESC) WHERE source='team';

-- Single-owner inbox. Only read_at changes after an event is appended. An
-- acknowledgment never changes a decision or work-item version.
CREATE TABLE work_center.event (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id integer REFERENCES work_center.job(id),
  version integer,
  actor text NOT NULL,
  kind text NOT NULL,
  text text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  created timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE (job_id, version),
  CHECK ((job_id IS NULL) = (version IS NULL))
);
CREATE INDEX unread_notices ON work_center.event(id DESC) WHERE read_at IS NULL;
ALTER TABLE work_center.job ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_center.event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA work_center FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA work_center FROM PUBLIC;
COMMIT;
