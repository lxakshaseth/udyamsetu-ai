-- Optional administrative setup. Do not run automatically or against production
-- before testing with the target PostgreSQL/pgvector versions and permissions.
-- Install pgvector separately using the database provider's approved process.
CREATE OR REPLACE FUNCTION app.create_scheme_hnsw_index(target_index uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  vector_schema text;
  dimensions integer;
  index_state text;
  index_name text;
BEGIN
  SELECT n.nspname INTO vector_schema FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'vector';
  IF vector_schema IS NULL THEN RAISE EXCEPTION 'pgvector extension is unavailable'; END IF;
  SELECT i.dimensions, i.state INTO dimensions, index_state
  FROM app.scheme_embedding_indexes i WHERE i.id = target_index FOR SHARE;
  IF dimensions IS NULL OR dimensions NOT BETWEEN 1 AND 2000 OR index_state <> 'READY' THEN
    RAISE EXCEPTION 'a ready embedding index with supported dimensions is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app.scheme_embeddings WHERE index_id = target_index) THEN
    RAISE EXCEPTION 'cannot index an empty embedding set';
  END IF;
  index_name := 'scheme_hnsw_' || replace(target_index::text, '-', '');
  EXECUTE format(
    'CREATE INDEX %I ON app.scheme_embeddings USING hnsw ((vector::%I.vector(%s)) %I.vector_cosine_ops) WHERE index_id = %L::uuid',
    index_name, vector_schema, dimensions, vector_schema, target_index
  );
  RETURN index_name;
END $$;
REVOKE ALL ON FUNCTION app.create_scheme_hnsw_index(uuid) FROM PUBLIC;
