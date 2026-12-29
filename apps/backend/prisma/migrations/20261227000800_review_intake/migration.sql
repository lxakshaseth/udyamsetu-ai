-- Nullable fields preserve legacy records; new intake requires all three.
ALTER TABLE app.escalations ADD COLUMN source_revision integer, ADD COLUMN category text, ADD COLUMN issue_hash text;
ALTER TABLE app.escalations ADD CONSTRAINT escalation_source_revision_nonnegative CHECK (source_revision IS NULL OR source_revision >= 0);
ALTER TABLE app.escalations ADD CONSTRAINT escalation_snapshot_fk FOREIGN KEY (case_id, source_revision) REFERENCES app.case_versions(case_id, revision) ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX escalation_active_issue_unique ON app.escalations (case_id, source_revision, issue_hash) WHERE issue_hash IS NOT NULL AND status IN ('OPEN','ASSIGNED','IN_REVIEW');
CREATE INDEX escalation_case_created_idx ON app.escalations (case_id, created_at DESC, id DESC);
