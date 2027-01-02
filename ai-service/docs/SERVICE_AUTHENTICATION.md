# Service authentication

The service is private and does not authenticate end users. With `INTERNAL_API_ENABLED=false` (default), internal routes are not registered. Enabling them requires `AI_SERVICE_SECRET` with at least 32 ASCII, non-whitespace characters; weak repeated/placeholder production values are rejected. Set it through a secret manager or environment, never a committed file. A suitable credential can be generated locally with `python -c "import secrets; print(secrets.token_urlsafe(32))"`; do not paste it into logs or documentation.

Internal requests use `Authorization: Bearer <service-secret>`. A pure-ASGI gate authenticates before parsing request bodies; duplicate or malformed authorization is rejected. A second FastAPI security dependency documents and checks the bearer scheme. Standard-library `hmac.compare_digest` compares credentials. Invalid or missing credentials return 401 and `WWW-Authenticate: Bearer`; no credential source in query strings, JSON, or cookies is accepted. Health and development documentation remain public and must be network restricted appropriately.

For a short controlled rotation, configure a different `AI_SERVICE_PREVIOUS_SECRET`, deploy callers using the current secret, then remove the previous secret after the defined window. Both configured secrets require the same length and production quality checks. The response and logs do not reveal which secret matched. Rotation expiry and secret distribution are operational responsibilities; there is no automatic rotation service.

Use TLS on service-to-service traffic and restrict network ingress. This implementation alone is not mTLS, a network firewall, a distributed rate limiter, or a replacement for backend user/resource authorization. No live provider credentials are required.
