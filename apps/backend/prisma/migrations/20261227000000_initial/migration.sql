-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "app";
SET search_path = app, pg_catalog;

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'REVIEWER', 'RULE_MAINTAINER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'NEEDS_INFORMATION', 'UNDER_REVIEW', 'READY', 'CLOSED', 'DELETION_PENDING');

-- CreateEnum
CREATE TYPE "TurnType" AS ENUM ('TEXT', 'VOICE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "FactStatus" AS ENUM ('CANDIDATE', 'CONFIRMED', 'REJECTED', 'CONFLICTING', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "FactOrigin" AS ENUM ('USER_INPUT', 'VOICE', 'DOCUMENT', 'AI_EXTRACTION', 'REVIEWER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'PROCESSED', 'FAILED', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('OCR', 'TRANSCRIPTION', 'FACT_EXTRACTION', 'DOCUMENT_ANALYSIS', 'REPORT_GENERATION', 'DATA_DELETION');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "RuleSetStatus" AS ENUM ('DRAFT', 'UNDER_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ApplicabilityStatus" AS ENUM ('APPLICABLE', 'NOT_APPLICABLE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "FulfillmentStatus" AS ENUM ('SATISFIED', 'MISSING', 'FAILED', 'CONFLICTING', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ReadinessStatus" AS ENUM ('READY', 'BLOCKED', 'NEEDS_REVIEW', 'INCOMPLETE');

-- CreateEnum
CREATE TYPE "ExportType" AS ENUM ('APPLICATION_DRAFT', 'READINESS_REPORT', 'CLARIFICATION_NOTE', 'JSON_EXPORT');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_REVIEW', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "auth_user_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'OWNER',
    "preferred_language" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_until" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journeys" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "is_training" BOOLEAN NOT NULL,
    "is_active" BOOLEAN NOT NULL,
    "configuration" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "journeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cases" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "journey_id" UUID NOT NULL,
    "case_reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "status" "CaseStatus" NOT NULL DEFAULT 'DRAFT',
    "current_revision" INTEGER NOT NULL DEFAULT 0,
    "active_ruleset_id" UUID NOT NULL,
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "retention_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_versions" (
    "case_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "confirmed_facts" JSONB NOT NULL,
    "evidence_snapshot" JSONB NOT NULL,
    "ruleset_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "change_reason" TEXT NOT NULL,
    "change_summary" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "case_versions_pkey" PRIMARY KEY ("case_id","revision")
);

-- CreateTable
CREATE TABLE "turns" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "actor_id" UUID,
    "turn_number" INTEGER NOT NULL,
    "type" "TurnType" NOT NULL,
    "language" TEXT NOT NULL,
    "input_text" TEXT,
    "transcript" TEXT,
    "audio_object_key" TEXT,
    "confidence" DECIMAL(4,3),
    "input_revision" INTEGER NOT NULL,
    "response_text" TEXT,
    "processing_metadata" JSONB NOT NULL,
    "audio_deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "turns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fact_events" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "turn_id" UUID,
    "document_id" UUID,
    "field_name" TEXT NOT NULL,
    "typed_value" JSONB NOT NULL,
    "value_type" TEXT NOT NULL,
    "unit" TEXT,
    "period" TEXT,
    "origin" "FactOrigin" NOT NULL,
    "status" "FactStatus" NOT NULL,
    "confidence" DECIMAL(4,3),
    "source_location" JSONB,
    "source_quote" TEXT,
    "revision" INTEGER NOT NULL,
    "actor_id" UUID,
    "supersedes_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fact_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sites" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "site_reference" TEXT NOT NULL,
    "site_name" TEXT NOT NULL,
    "site_type" TEXT NOT NULL,
    "address" JSONB,
    "is_active" BOOLEAN NOT NULL,
    "classification_status" TEXT NOT NULL,
    "created_revision" INTEGER NOT NULL,
    "removed_revision" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "original_file_name" TEXT NOT NULL,
    "object_key" TEXT NOT NULL,
    "bucket_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_size" BIGINT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "status" "DocumentStatus" NOT NULL,
    "page_count" INTEGER,
    "extraction_version" TEXT,
    "metadata" JSONB NOT NULL,
    "retention_until" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "document_id" UUID,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "input_revision" INTEGER NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "run_after" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(6),
    "locked_by" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "error_code" TEXT,
    "sanitized_error" TEXT,
    "result" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidences" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "document_id" UUID,
    "fact_event_id" UUID,
    "site_id" UUID,
    "requirement_code" TEXT NOT NULL,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "page_number" INTEGER,
    "region" JSONB,
    "extracted_value" JSONB,
    "confidence" DECIMAL(4,3),
    "accepted_by_id" UUID,
    "accepted_at" TIMESTAMPTZ(6),
    "valid_from_revision" INTEGER NOT NULL,
    "valid_until_revision" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sources" (
    "id" UUID NOT NULL,
    "source_code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "source_url" TEXT,
    "jurisdiction" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "effective_until" TIMESTAMPTZ(6),
    "content_hash" TEXT NOT NULL,
    "is_training" BOOLEAN NOT NULL,
    "review_status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "passages" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "passage_code" TEXT NOT NULL,
    "page_number" INTEGER,
    "section" TEXT NOT NULL,
    "clause" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "normalized_text" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_sets" (
    "id" UUID NOT NULL,
    "journey_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "RuleSetStatus" NOT NULL DEFAULT 'DRAFT',
    "is_training" BOOLEAN NOT NULL,
    "created_by_id" UUID NOT NULL,
    "reviewed_by_id" UUID,
    "published_at" TIMESTAMPTZ(6),
    "effective_from" TIMESTAMPTZ(6),
    "effective_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rule_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rules" (
    "id" UUID NOT NULL,
    "ruleset_id" UUID NOT NULL,
    "rule_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "predicate" JSONB NOT NULL,
    "exceptions" JSONB NOT NULL,
    "required_evidence" JSONB NOT NULL,
    "result_configuration" JSONB NOT NULL,
    "priority" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rule_passages" (
    "rule_id" UUID NOT NULL,
    "passage_id" UUID NOT NULL,
    "relationship_type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rule_passages_pkey" PRIMARY KEY ("rule_id","passage_id")
);

-- CreateTable
CREATE TABLE "evaluations" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "ruleset_id" UUID NOT NULL,
    "route" TEXT,
    "readiness_status" "ReadinessStatus" NOT NULL,
    "is_ready" BOOLEAN NOT NULL,
    "blockers" JSONB NOT NULL,
    "missing_requirements" JSONB NOT NULL,
    "conflicts" JSONB NOT NULL,
    "changes" JSONB NOT NULL,
    "explanation" JSONB NOT NULL,
    "evaluated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requirement_results" (
    "id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "requirement_code" TEXT NOT NULL,
    "site_id" UUID,
    "applicability" "ApplicabilityStatus" NOT NULL,
    "fulfillment" "FulfillmentStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence_references" JSONB NOT NULL,
    "cited_passages" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requirement_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exports" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "generated_by_id" UUID NOT NULL,
    "type" "ExportType" NOT NULL,
    "object_key" TEXT,
    "content_hash" TEXT,
    "status" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "superseded_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escalations" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "evaluation_id" UUID,
    "raised_by_id" UUID NOT NULL,
    "assignment_id" UUID,
    "question" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "EscalationStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "provenance" JSONB NOT NULL,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_actions" (
    "id" UUID NOT NULL,
    "escalation_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "action_type" TEXT NOT NULL,
    "comments" TEXT NOT NULL,
    "proposed_changes" JSONB,
    "source_references" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "case_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "revision" INTEGER,
    "request_id" TEXT NOT NULL,
    "reason" TEXT,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "case_id" UUID,
    "key" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "response_status" INTEGER,
    "response_reference" TEXT,
    "response_body" JSONB,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_auth_user_id_key" ON "users"("auth_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "journeys_code_version_key" ON "journeys"("code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "cases_case_reference_key" ON "cases"("case_reference");

-- CreateIndex
CREATE INDEX "cases_owner_id_status_idx" ON "cases"("owner_id", "status");

-- CreateIndex
CREATE INDEX "cases_owner_id_last_activity_at_idx" ON "cases"("owner_id", "last_activity_at");

-- CreateIndex
CREATE INDEX "cases_journey_id_idx" ON "cases"("journey_id");

-- CreateIndex
CREATE UNIQUE INDEX "turns_case_id_turn_number_key" ON "turns"("case_id", "turn_number");

-- CreateIndex
CREATE INDEX "fact_events_case_id_field_name_revision_idx" ON "fact_events"("case_id", "field_name", "revision");

-- CreateIndex
CREATE INDEX "fact_events_case_id_status_idx" ON "fact_events"("case_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sites_case_id_site_reference_key" ON "sites"("case_id", "site_reference");

-- CreateIndex
CREATE UNIQUE INDEX "documents_object_key_key" ON "documents"("object_key");

-- CreateIndex
CREATE INDEX "documents_case_id_status_idx" ON "documents"("case_id", "status");

-- CreateIndex
CREATE INDEX "documents_case_id_content_hash_idx" ON "documents"("case_id", "content_hash");

-- CreateIndex
CREATE INDEX "jobs_status_run_after_idx" ON "jobs"("status", "run_after");

-- CreateIndex
CREATE INDEX "evidences_case_id_requirement_code_site_id_idx" ON "evidences"("case_id", "requirement_code", "site_id");

-- CreateIndex
CREATE UNIQUE INDEX "sources_source_code_version_key" ON "sources"("source_code", "version");

-- CreateIndex
CREATE INDEX "passages_source_id_clause_idx" ON "passages"("source_id", "clause");

-- CreateIndex
CREATE UNIQUE INDEX "passages_source_id_passage_code_key" ON "passages"("source_id", "passage_code");

-- CreateIndex
CREATE UNIQUE INDEX "rule_sets_journey_id_version_key" ON "rule_sets"("journey_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "rules_ruleset_id_rule_code_key" ON "rules"("ruleset_id", "rule_code");

-- CreateIndex
CREATE UNIQUE INDEX "evaluations_case_id_revision_ruleset_id_key" ON "evaluations"("case_id", "revision", "ruleset_id");

-- CreateIndex
CREATE INDEX "audit_logs_case_id_created_at_idx" ON "audit_logs"("case_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_request_id_idx" ON "audit_logs"("request_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_actor_id_operation_key_key" ON "idempotency_keys"("actor_id", "operation", "key");

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cases" ADD CONSTRAINT "cases_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cases" ADD CONSTRAINT "cases_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "journeys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cases" ADD CONSTRAINT "cases_active_ruleset_id_fkey" FOREIGN KEY ("active_ruleset_id") REFERENCES "rule_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_versions" ADD CONSTRAINT "case_versions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_versions" ADD CONSTRAINT "case_versions_ruleset_id_fkey" FOREIGN KEY ("ruleset_id") REFERENCES "rule_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_versions" ADD CONSTRAINT "case_versions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turns" ADD CONSTRAINT "turns_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turns" ADD CONSTRAINT "turns_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fact_events" ADD CONSTRAINT "fact_events_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fact_events" ADD CONSTRAINT "fact_events_turn_id_fkey" FOREIGN KEY ("turn_id") REFERENCES "turns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fact_events" ADD CONSTRAINT "fact_events_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fact_events" ADD CONSTRAINT "fact_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fact_events" ADD CONSTRAINT "fact_events_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "fact_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sites" ADD CONSTRAINT "sites_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_fact_event_id_fkey" FOREIGN KEY ("fact_event_id") REFERENCES "fact_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "passages" ADD CONSTRAINT "passages_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_sets" ADD CONSTRAINT "rule_sets_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "journeys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_sets" ADD CONSTRAINT "rule_sets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_sets" ADD CONSTRAINT "rule_sets_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rules" ADD CONSTRAINT "rules_ruleset_id_fkey" FOREIGN KEY ("ruleset_id") REFERENCES "rule_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_passages" ADD CONSTRAINT "rule_passages_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rule_passages" ADD CONSTRAINT "rule_passages_passage_id_fkey" FOREIGN KEY ("passage_id") REFERENCES "passages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_ruleset_id_fkey" FOREIGN KEY ("ruleset_id") REFERENCES "rule_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_results" ADD CONSTRAINT "requirement_results_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_results" ADD CONSTRAINT "requirement_results_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requirement_results" ADD CONSTRAINT "requirement_results_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_generated_by_id_fkey" FOREIGN KEY ("generated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_raised_by_id_fkey" FOREIGN KEY ("raised_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_actions" ADD CONSTRAINT "review_actions_escalation_id_fkey" FOREIGN KEY ("escalation_id") REFERENCES "escalations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_actions" ADD CONSTRAINT "review_actions_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_actions" ADD CONSTRAINT "review_actions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Constraints that Prisma cannot express.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE app.cases ADD CONSTRAINT cases_revision_nonnegative CHECK (current_revision >= 0);
ALTER TABLE app.case_versions ADD CONSTRAINT versions_revision_nonnegative CHECK (revision >= 0);
ALTER TABLE app.assignments ADD CONSTRAINT assignment_dates CHECK (valid_until IS NULL OR valid_until > valid_from);
ALTER TABLE app.assignments ADD CONSTRAINT assignment_no_overlap EXCLUDE USING gist (case_id WITH =, reviewer_id WITH =, tstzrange(valid_from, valid_until, '[)') WITH &&) WHERE (revoked_at IS NULL);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_confidence CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1);
ALTER TABLE app.turns ADD CONSTRAINT turns_confidence CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1);
ALTER TABLE app.evidences ADD CONSTRAINT evidence_confidence CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1);
ALTER TABLE app.evidences ADD CONSTRAINT evidence_source CHECK (document_id IS NOT NULL OR fact_event_id IS NOT NULL);
ALTER TABLE app.rule_sets ADD CONSTRAINT rule_review CHECK (reviewed_by_id IS NULL OR reviewed_by_id <> created_by_id);
ALTER TABLE app.rule_sets ADD CONSTRAINT publication_review CHECK (status <> 'PUBLISHED' OR (reviewed_by_id IS NOT NULL AND published_at IS NOT NULL));
ALTER TABLE app.evaluations ADD CONSTRAINT evaluation_ready_consistent CHECK (is_ready = (readiness_status = 'READY'));
ALTER TABLE app.documents ADD CONSTRAINT positive_file_size CHECK (file_size > 0);
ALTER TABLE app.jobs ADD CONSTRAINT valid_attempts CHECK (attempt_count >= 0 AND max_attempts > 0 AND attempt_count <= max_attempts);
CREATE INDEX passages_search_idx ON app.passages USING gin (to_tsvector('simple', normalized_text));
-- Supporting unique keys enforce same-case relationships.
ALTER TABLE app.turns ADD CONSTRAINT turns_id_case_unique UNIQUE (id, case_id);
ALTER TABLE app.documents ADD CONSTRAINT documents_id_case_unique UNIQUE (id, case_id);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_id_case_unique UNIQUE (id, case_id);
ALTER TABLE app.sites ADD CONSTRAINT sites_id_case_unique UNIQUE (id, case_id);
ALTER TABLE app.evaluations ADD CONSTRAINT evaluations_id_case_unique UNIQUE (id, case_id);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_turn_case_fk FOREIGN KEY (turn_id, case_id) REFERENCES app.turns (id, case_id);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_document_case_fk FOREIGN KEY (document_id, case_id) REFERENCES app.documents (id, case_id);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_prior_case_fk FOREIGN KEY (supersedes_id, case_id) REFERENCES app.fact_events (id, case_id);
ALTER TABLE app.fact_events ADD CONSTRAINT facts_revision_fk FOREIGN KEY (case_id, revision) REFERENCES app.case_versions (case_id, revision);
ALTER TABLE app.evidences ADD CONSTRAINT evidence_document_case_fk FOREIGN KEY (document_id, case_id) REFERENCES app.documents (id, case_id);
ALTER TABLE app.evidences ADD CONSTRAINT evidence_fact_case_fk FOREIGN KEY (fact_event_id, case_id) REFERENCES app.fact_events (id, case_id);
ALTER TABLE app.evidences ADD CONSTRAINT evidence_site_case_fk FOREIGN KEY (site_id, case_id) REFERENCES app.sites (id, case_id);
ALTER TABLE app.jobs ADD CONSTRAINT jobs_document_case_fk FOREIGN KEY (document_id, case_id) REFERENCES app.documents (id, case_id);
ALTER TABLE app.exports ADD CONSTRAINT exports_evaluation_case_fk FOREIGN KEY (evaluation_id, case_id) REFERENCES app.evaluations (id, case_id);
ALTER TABLE app.evaluations ADD CONSTRAINT evaluation_revision_fk FOREIGN KEY (case_id, revision) REFERENCES app.case_versions (case_id, revision);
CREATE FUNCTION app.prevent_snapshot_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'case snapshots are immutable'; END $$;
CREATE TRIGGER immutable_case_version BEFORE UPDATE OR DELETE ON app.case_versions FOR EACH ROW EXECUTE FUNCTION app.prevent_snapshot_mutation();
REVOKE ALL ON SCHEMA app FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA app FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON SCHEMA app FROM anon; REVOKE ALL ON ALL TABLES IN SCHEMA app FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON SCHEMA app FROM authenticated; REVOKE ALL ON ALL TABLES IN SCHEMA app FROM authenticated; END IF;
END $$;
