# Idempotency: implemented subset

Case creation requires an 8–128-character key composed of letters, digits, dot, underscore, colon or hyphen. The key is unique per actor and operation. A SHA-256 fingerprint covers normalized journey, title and language. The reservation, case, snapshot, audit event and result reference commit atomically. Reuse with a different fingerprint returns 409; replay rechecks ownership and deletion status. Expired keys are removed lazily on reuse after 24 hours.

The replay reads the current case rather than a frozen original response, so it is not full response replay. There is no background cleanup, configurable expiry, general idempotency service, or support for other mutations. Review race, retry and authorization behavior before production use.
