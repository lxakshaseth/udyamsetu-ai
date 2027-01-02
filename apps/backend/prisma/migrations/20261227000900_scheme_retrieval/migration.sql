-- Additive storage; no data is populated and no production capability is enabled.
CREATE TABLE "app"."schemes" (
  "id" UUID NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL,
  CONSTRAINT "schemes_pkey" PRIMARY KEY ("id"), CONSTRAINT "schemes_code_key" UNIQUE ("code")
);
CREATE TABLE "app"."scheme_versions" (
  "id" UUID NOT NULL, "scheme_id" UUID NOT NULL, "version" TEXT NOT NULL,
  "published" BOOLEAN NOT NULL DEFAULT false, "active" BOOLEAN NOT NULL DEFAULT false,
  "effective_from" TIMESTAMPTZ(6) NOT NULL, "effective_until" TIMESTAMPTZ(6),
  CONSTRAINT "scheme_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheme_versions_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "app"."schemes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_versions_scheme_id_version_key" UNIQUE ("scheme_id", "version"),
  CONSTRAINT "scheme_versions_date_check" CHECK ("effective_until" IS NULL OR "effective_until" > "effective_from"),
  CONSTRAINT "scheme_versions_active_published_check" CHECK (NOT "active" OR "published")
);
CREATE UNIQUE INDEX "scheme_versions_one_active" ON "app"."scheme_versions" ("scheme_id") WHERE "active";
CREATE INDEX "scheme_versions_published_active_effective_from_effective_until_idx" ON "app"."scheme_versions" ("published", "active", "effective_from", "effective_until");
CREATE TABLE "app"."scheme_version_sources" (
  "scheme_version_id" UUID NOT NULL, "source_id" UUID NOT NULL,
  CONSTRAINT "scheme_version_sources_pkey" PRIMARY KEY ("scheme_version_id", "source_id"),
  CONSTRAINT "scheme_version_sources_version_fkey" FOREIGN KEY ("scheme_version_id") REFERENCES "app"."scheme_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_version_sources_source_fkey" FOREIGN KEY ("source_id") REFERENCES "app"."sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "app"."scheme_embedding_indexes" (
  "id" UUID NOT NULL, "scheme_version_id" UUID NOT NULL, "model_version" TEXT NOT NULL,
  "dimensions" INTEGER NOT NULL, "state" TEXT NOT NULL DEFAULT 'BUILDING',
  CONSTRAINT "scheme_embedding_indexes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheme_embedding_indexes_version_fkey" FOREIGN KEY ("scheme_version_id") REFERENCES "app"."scheme_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_embedding_indexes_version_model_key" UNIQUE ("scheme_version_id", "model_version"),
  CONSTRAINT "scheme_embedding_indexes_dimension_check" CHECK ("dimensions" BETWEEN 1 AND 4096),
  CONSTRAINT "scheme_embedding_indexes_state_check" CHECK ("state" IN ('BUILDING','READY','RETIRED'))
);
CREATE TABLE "app"."scheme_embeddings" (
  "index_id" UUID NOT NULL, "passage_id" UUID NOT NULL, "vector" DOUBLE PRECISION[] NOT NULL,
  CONSTRAINT "scheme_embeddings_pkey" PRIMARY KEY ("index_id", "passage_id"),
  CONSTRAINT "scheme_embeddings_index_fkey" FOREIGN KEY ("index_id") REFERENCES "app"."scheme_embedding_indexes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_embeddings_passage_fkey" FOREIGN KEY ("passage_id") REFERENCES "app"."passages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_embeddings_size_check" CHECK (cardinality("vector") BETWEEN 1 AND 4096)
);
-- Prevent inserting a vector from an unrelated source or with the wrong dimension.
-- READY indexes are immutable; build a replacement before switching versions.
CREATE FUNCTION "app"."validate_scheme_embedding"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected_dimension INTEGER; index_state TEXT; permitted BOOLEAN;
BEGIN
  SELECT i."dimensions", i."state", EXISTS (
    SELECT 1 FROM "app"."passages" p
    JOIN "app"."scheme_version_sources" s ON s."source_id" = p."source_id"
    WHERE p."id" = NEW."passage_id" AND s."scheme_version_id" = i."scheme_version_id"
  ) INTO expected_dimension, index_state, permitted
  FROM "app"."scheme_embedding_indexes" i WHERE i."id" = NEW."index_id" FOR SHARE;
  IF expected_dimension IS NULL OR index_state <> 'BUILDING' OR NOT permitted OR
     cardinality(NEW."vector") <> expected_dimension OR array_position(NEW."vector", NULL) IS NOT NULL OR
     EXISTS (SELECT 1 FROM unnest(NEW."vector") AS v WHERE v = 'NaN'::float8 OR abs(v) > 1.0001) OR
     NOT ((SELECT sum(v * v) FROM unnest(NEW."vector") AS v) BETWEEN 0.9998 AND 1.0002) THEN
    RAISE EXCEPTION 'invalid scheme embedding';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "scheme_embedding_validate" BEFORE INSERT OR UPDATE ON "app"."scheme_embeddings"
  FOR EACH ROW EXECUTE FUNCTION "app"."validate_scheme_embedding"();
CREATE FUNCTION "app"."guard_scheme_embedding_index"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."scheme_version_id" <> OLD."scheme_version_id" OR NEW."model_version" <> OLD."model_version" OR
      NEW."dimensions" <> OLD."dimensions") AND EXISTS (
      SELECT 1 FROM "app"."scheme_embeddings" WHERE "index_id" = OLD."id") THEN
    RAISE EXCEPTION 'nonempty index metadata is immutable';
  END IF;
  IF OLD."state" <> 'BUILDING' AND
     (NEW."scheme_version_id" <> OLD."scheme_version_id" OR NEW."model_version" <> OLD."model_version" OR
      NEW."dimensions" <> OLD."dimensions" OR NEW."state" NOT IN (OLD."state", 'RETIRED')) THEN
    RAISE EXCEPTION 'published index is immutable';
  END IF;
  IF OLD."state" = 'RETIRED' AND NEW."state" <> 'RETIRED' THEN
    RAISE EXCEPTION 'retired index cannot be reactivated';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "scheme_embedding_index_guard" BEFORE UPDATE ON "app"."scheme_embedding_indexes"
  FOR EACH ROW EXECUTE FUNCTION "app"."guard_scheme_embedding_index"();
CREATE FUNCTION "app"."guard_scheme_embedding_delete"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT "state" FROM "app"."scheme_embedding_indexes" WHERE "id" = OLD."index_id" FOR SHARE) <> 'BUILDING' THEN
    RAISE EXCEPTION 'published index is immutable';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER "scheme_embedding_delete_guard" BEFORE DELETE ON "app"."scheme_embeddings"
  FOR EACH ROW EXECUTE FUNCTION "app"."guard_scheme_embedding_delete"();
CREATE TABLE "app"."scheme_assessments" (
  "id" UUID NOT NULL, "scheme_version_id" UUID NOT NULL, "evaluation_id" UUID NOT NULL, "status" TEXT NOT NULL,
  CONSTRAINT "scheme_assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheme_assessments_version_fkey" FOREIGN KEY ("scheme_version_id") REFERENCES "app"."scheme_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_assessments_evaluation_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "app"."evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheme_assessments_version_evaluation_key" UNIQUE ("scheme_version_id", "evaluation_id"),
  CONSTRAINT "scheme_assessments_status_check" CHECK ("status" IN ('ELIGIBLE','INELIGIBLE','UNKNOWN'))
);
