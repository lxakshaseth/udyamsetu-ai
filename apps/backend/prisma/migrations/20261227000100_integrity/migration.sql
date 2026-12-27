SET search_path = app, pg_catalog;
ALTER TABLE app.rule_sets ADD CONSTRAINT ruleset_id_journey_unique UNIQUE (id, journey_id);
ALTER TABLE app.cases ADD CONSTRAINT case_id_journey_unique UNIQUE (id, journey_id);
ALTER TABLE app.cases ADD CONSTRAINT case_ruleset_journey_fk FOREIGN KEY (active_ruleset_id, journey_id) REFERENCES app.rule_sets (id, journey_id);
ALTER TABLE app.case_versions ADD CONSTRAINT version_case_revision_ruleset_unique UNIQUE (case_id, revision, ruleset_id);
ALTER TABLE app.evaluations ADD CONSTRAINT evaluation_snapshot_ruleset_fk FOREIGN KEY (case_id, revision, ruleset_id) REFERENCES app.case_versions (case_id, revision, ruleset_id);
ALTER TABLE app.rules ADD CONSTRAINT rule_id_ruleset_unique UNIQUE (id, ruleset_id);
ALTER TABLE app.evaluations ADD CONSTRAINT evaluation_id_ruleset_unique UNIQUE (id, ruleset_id);
CREATE FUNCTION app.check_requirement_rule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM app.evaluations e JOIN app.rules r ON r.ruleset_id = e.ruleset_id WHERE e.id = NEW.evaluation_id AND r.id = NEW.rule_id) THEN RAISE EXCEPTION 'rule is not in evaluation ruleset' USING ERRCODE = '23503'; END IF;
 IF NEW.site_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app.evaluations e JOIN app.sites s ON s.case_id = e.case_id WHERE e.id = NEW.evaluation_id AND s.id = NEW.site_id) THEN RAISE EXCEPTION 'site is not in evaluation case' USING ERRCODE = '23503'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER requirement_rule_check BEFORE INSERT OR UPDATE ON app.requirement_results FOR EACH ROW EXECUTE FUNCTION app.check_requirement_rule();
CREATE FUNCTION app.check_export_readiness() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.type = 'APPLICATION_DRAFT' AND NOT EXISTS (SELECT 1 FROM app.evaluations WHERE id = NEW.evaluation_id AND case_id = NEW.case_id AND is_ready) THEN RAISE EXCEPTION 'draft requires ready evaluation' USING ERRCODE = '23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER export_readiness_check BEFORE INSERT OR UPDATE ON app.exports FOR EACH ROW EXECUTE FUNCTION app.check_export_readiness();
