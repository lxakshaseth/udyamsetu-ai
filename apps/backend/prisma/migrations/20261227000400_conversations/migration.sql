CREATE TYPE app."TurnStatus" AS ENUM ('RECEIVED','QUEUED','PROCESSING','AWAITING_CONFIRMATION','AWAITING_CLARIFICATION','COMPLETED','FAILED','CANCELLED','SUPERSEDED');
ALTER TABLE app.cases ADD COLUMN next_turn_number INTEGER NOT NULL DEFAULT 1;
UPDATE app.cases c SET next_turn_number = COALESCE((SELECT MAX(t.turn_number)+1 FROM app.turns t WHERE t.case_id = c.id),1);
ALTER TABLE app.cases ADD CONSTRAINT next_turn_number_positive CHECK (next_turn_number > 0);
ALTER TABLE app.turns ADD COLUMN status app."TurnStatus" NOT NULL DEFAULT 'RECEIVED', ADD COLUMN processing_version INTEGER NOT NULL DEFAULT 1, ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0, ADD COLUMN failure_code TEXT, ADD COLUMN processed_at TIMESTAMPTZ, ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE app.turns ADD CONSTRAINT turn_versions_valid CHECK (processing_version > 0 AND retry_count >= 0);
ALTER TABLE app.turns ADD CONSTRAINT turn_revision_fk FOREIGN KEY (case_id,input_revision) REFERENCES app.case_versions(case_id,revision);
ALTER TABLE app.jobs ADD COLUMN turn_id UUID REFERENCES app.turns(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE app.jobs ADD CONSTRAINT job_turn_case_fk FOREIGN KEY (turn_id,case_id) REFERENCES app.turns(id,case_id);
CREATE INDEX jobs_turn_id_idx ON app.jobs(turn_id);
-- Keep counter ahead of turns inserted by imports or seed fixtures as well as normal submissions.
CREATE FUNCTION app.sync_next_turn_number() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE app.cases SET next_turn_number = GREATEST(next_turn_number, NEW.turn_number + 1) WHERE id = NEW.case_id;
  RETURN NEW;
END $$;
CREATE TRIGGER sync_next_turn_number AFTER INSERT ON app.turns FOR EACH ROW EXECUTE FUNCTION app.sync_next_turn_number();
