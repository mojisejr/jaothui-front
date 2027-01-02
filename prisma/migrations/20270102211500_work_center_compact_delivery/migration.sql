-- Keep the original Discord receipt unique. An edit points at the original
-- message. An escalation has both its own receipt and the edited target.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE work_center.delivery
  ADD COLUMN target_id text REFERENCES work_center.delivery(message_id),
  DROP CONSTRAINT delivery_status_check,
  ADD CONSTRAINT delivery_status_check CHECK (status IN ('pending','sending','sent','review','edited','grouped')),
  ADD CONSTRAINT delivery_target_check CHECK (
    (status = 'edited' AND target_id IS NOT NULL) OR
    (status = 'sent' AND (target_id IS NULL OR target_id <> message_id)) OR
    (status NOT IN ('sent','edited') AND target_id IS NULL)
  );
COMMIT;
