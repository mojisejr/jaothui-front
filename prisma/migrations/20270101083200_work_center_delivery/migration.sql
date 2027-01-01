-- Queue only new job events. Never replay historical tickets or delivery notices.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE work_center.delivery (
  event_id integer PRIMARY KEY REFERENCES work_center.event(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','review')),
  due timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  receipt uuid UNIQUE,
  message_id text UNIQUE,
  sent_at timestamptz,
  CHECK ((status='sent') = (message_id IS NOT NULL))
);
CREATE INDEX delivery_due ON work_center.delivery(due,event_id)
  WHERE status IN ('pending','sending');
ALTER TABLE work_center.delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON work_center.delivery FROM PUBLIC;
CREATE FUNCTION work_center.enqueue_delivery() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO work_center.delivery(event_id) VALUES (NEW.id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION work_center.enqueue_delivery() FROM PUBLIC;
CREATE TRIGGER enqueue_delivery AFTER INSERT ON work_center.event
  FOR EACH ROW WHEN (NEW.job_id IS NOT NULL) EXECUTE FUNCTION work_center.enqueue_delivery();
COMMIT;
