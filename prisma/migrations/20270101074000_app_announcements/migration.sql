-- JT-00005. Server-only schema shared with the dashboard. No client roles.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE SCHEMA app_announcements;
REVOKE ALL ON SCHEMA app_announcements FROM PUBLIC;

CREATE TABLE app_announcements.post (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  link text CHECK (length(link) <= 2048 AND link ~ '^https://[^[:space:]]+$'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  published_at timestamptz DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON app_announcements.post FROM PUBLIC;
CREATE INDEX announcements_visible ON app_announcements.post (published_at DESC, id DESC)
  WHERE published_at IS NOT NULL;
COMMIT;
