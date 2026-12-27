ALTER TYPE app."JobType" ADD VALUE IF NOT EXISTS 'EVALUATION';
ALTER TABLE app.fact_events ADD COLUMN original_value JSONB, ADD COLUMN original_unit TEXT, ADD COLUMN decision_reason TEXT, ADD COLUMN input_revision INTEGER, ADD COLUMN candidate_id UUID;
ALTER TABLE app.fact_events ADD CONSTRAINT fact_candidate_unique UNIQUE (candidate_id);
ALTER TABLE app.fact_events ADD CONSTRAINT fact_candidate_id_case_fk FOREIGN KEY (candidate_id, case_id) REFERENCES app.fact_events(id, case_id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE app.fact_events ADD CONSTRAINT fact_candidate_not_self CHECK (candidate_id IS NULL OR candidate_id <> id);
ALTER TABLE app.fact_events ADD CONSTRAINT fact_input_revision_valid CHECK (input_revision IS NULL OR input_revision >= 0);
ALTER TABLE app.fact_events ADD CONSTRAINT fact_candidate_id_fk FOREIGN KEY (candidate_id) REFERENCES app.fact_events(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE app.fact_events ADD CONSTRAINT fact_input_revision_case_fk FOREIGN KEY (case_id, input_revision) REFERENCES app.case_versions(case_id, revision) ON DELETE RESTRICT ON UPDATE CASCADE;
