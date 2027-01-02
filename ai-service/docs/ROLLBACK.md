# Rollback

No production deployment configuration or image registry is established in this checkout. Before deployment, record the approved image digest, application configuration, secrets references, schema and processing versions, provider configuration and previous working release. Verify backups and restoration separately before changing persistent state.

Roll back through the deployment platform to the previously verified immutable image digest and its compatible configuration. Disable affected optional processing while validating liveness, readiness, internal authentication and a synthetic workflow. Do not automatically reverse database migrations or delete stored records. Review migration compatibility and recovery with the database owner.

Retrieval and embedding indexing are not implemented here. When introduced, retain the prior approved embedding set until replacement indexing and validation finish; never mix incompatible model versions. Restore matching prompt, model and policy versions along with the application. Test this procedure in staging before relying on it.
