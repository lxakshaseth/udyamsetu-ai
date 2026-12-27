# Authentication API

Only `GET /v1/auth/me` is registered. It requires a verified access token and an active backend session, but no login or session issuance endpoint exists yet; anonymous requests receive the standard 401 response. Swagger lists this endpoint. Other requested authentication endpoints have not been implemented. Health routes remain public.
