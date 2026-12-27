-- Prevent concurrent active reevaluation jobs for the same case revision.
CREATE UNIQUE INDEX jobs_active_evaluation_revision_key ON app.jobs (case_id, input_revision) WHERE type = 'EVALUATION' AND status IN ('PENDING', 'PROCESSING');
