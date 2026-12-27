ALTER TABLE app.cases ADD COLUMN metadata_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE app.cases ADD CONSTRAINT cases_metadata_version_nonnegative CHECK (metadata_version >= 0);
CREATE SEQUENCE app.case_reference_seq AS BIGINT START WITH 1;
REVOKE ALL ON SEQUENCE app.case_reference_seq FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON SEQUENCE app.case_reference_seq FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON SEQUENCE app.case_reference_seq FROM authenticated; END IF;
END $$;
