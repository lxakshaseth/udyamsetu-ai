-- Do not allow duplicate active pending mappings for the same document, requirement and site.
CREATE UNIQUE INDEX evidence_pending_document_scope_key ON app.evidences (case_id, document_id, requirement_code, site_id) NULLS NOT DISTINCT WHERE status = 'PENDING' AND valid_until_revision IS NULL AND document_id IS NOT NULL;
