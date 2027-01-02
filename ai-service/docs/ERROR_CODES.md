# Error codes

| Status | Current examples | Retry guidance |
| --- | --- | --- |
| 400 | `BAD_REQUEST`, `INVALID_REQUEST_PAYLOAD`, `INVALID_DEADLINE` | Fix request metadata. |
| 401 | `AUTHENTICATION_REQUIRED` | Repair service credentials; responses carry `WWW-Authenticate: Bearer`. |
| 403 | `PROVIDER_NOT_ALLOWED` | Do not retry without an authorized policy/configuration change. |
| 409 | `METADATA_MISMATCH` | Fix inconsistent metadata. |
| 413 | `PAYLOAD_TOO_LARGE` | Reduce request size. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Send JSON. |
| 422 | `VALIDATION_ERROR`, `INVALID_FILE_REFERENCE`, `UNSUPPORTED_LANGUAGE`, `INVALID_REQUEST_PAYLOAD` | Fix input; rejected values are not included. |
| 429 | `CONCURRENCY_LIMIT_EXCEEDED` | Capacity may recover; retry according to caller deadline and bounded policy. |
| 503 | `CAPABILITY_DISABLED` | `retryable: false`: this phase has no provider implementation. Existing NestJS client currently retries generic 503s and reports UNAVAILABLE; do not enable it for real workflows. |
| 504 | `DEADLINE_EXCEEDED` | Request deadline has expired; do not reuse the expired budget. |

The current response envelope contains `success: false`, a sanitized error object, request ID, schema version, and correlation ID when available. It does not expose raw body data, rejected signed URLs or credentials. The NestJS client currently does not parse this envelope, so compatibility must be revisited before enabling processing.
