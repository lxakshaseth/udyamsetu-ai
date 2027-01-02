import re
import time
from uuid import uuid4

import structlog
from starlette.datastructures import MutableHeaders
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.authentication import valid_service_credential
from app.core.config import Settings

ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def safe_id(value: str | None) -> str:
    return value if value and ID_PATTERN.fullmatch(value) else str(uuid4())


class RequestMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.settings = settings

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        raw = scope.get("headers", [])
        headers = {key.lower(): value for key, value in raw}
        request_id = safe_id(headers.get(b"x-request-id", b"").decode("latin-1"))
        correlation = (
            safe_id(headers[b"x-correlation-id"].decode("latin-1"))
            if b"x-correlation-id" in headers
            else None
        )
        operation = (
            safe_id(headers[b"x-operation-id"].decode("latin-1"))
            if b"x-operation-id" in headers
            else None
        )
        scope.setdefault("state", {})["request_id"] = request_id
        if correlation:
            scope["state"]["correlation_id"] = correlation
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            requestId=request_id, correlationId=correlation, operationId=operation
        )
        start = time.monotonic()
        status = 500
        started = False
        limit = self.settings.max_request_size_mb * 1024 * 1024
        received = 0

        async def safe_send(message: Message) -> None:
            nonlocal status, started
            if message["type"] == "http.response.start":
                status = message["status"]
                started = True
                response_headers = MutableHeaders(scope=message)
                response_headers["X-Request-ID"] = scope["state"]["request_id"]
                response_correlation = scope["state"].get("correlation_id", correlation)
                if response_correlation:
                    response_headers["X-Correlation-ID"] = response_correlation
                response_headers["X-Content-Type-Options"] = "nosniff"
                response_headers["X-Frame-Options"] = "DENY"
                response_headers["Referrer-Policy"] = "no-referrer"
                response_headers["Cache-Control"] = "no-store"
            await send(message)

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise HTTPException(status_code=413)
            return message

        async def reject(code: int, error_code: str, challenge: bool = False) -> None:
            response = JSONResponse(
                status_code=code,
                headers={"WWW-Authenticate": "Bearer"} if challenge else None,
                content={
                    "success": False,
                    "error": {"code": error_code, "message": "Request could not be completed."},
                    "requestId": request_id,
                    "schemaVersion": "1.0",
                },
            )
            await response(scope, receive, safe_send)

        try:
            lengths = [value for key, value in raw if key.lower() == b"content-length"]
            auth_values = [value for key, value in raw if key.lower() == b"authorization"]
            internal = (
                scope.get("path", "").startswith("/internal/")
                or scope.get("path", "").rstrip("/") == "/v1/facts/extract"
            )
            if (
                internal
                and self.settings.internal_api_enabled
                and (
                    len(auth_values) != 1
                    or not valid_service_credential(auth_values[0].decode("latin-1"), self.settings)
                )
            ):
                await reject(401, "AUTHENTICATION_REQUIRED", challenge=True)
            elif (
                internal
                and self.settings.internal_api_enabled
                and scope.get("method") == "POST"
                and (
                    len([value for key, value in raw if key.lower() == b"content-type"]) != 1
                    or headers.get(b"content-type", b"").split(b";", 1)[0].strip().lower()
                    != b"application/json"
                )
            ):
                await reject(415, "UNSUPPORTED_MEDIA_TYPE")
            elif len(lengths) > 1 or (
                lengths and (not lengths[0].isdigit() or len(lengths[0]) > 20)
            ):
                await reject(400, "BAD_REQUEST")
            elif lengths and int(lengths[0]) > limit:
                await reject(413, "PAYLOAD_TOO_LARGE")
            else:
                await self.app(scope, limited_receive, safe_send)
        except Exception:
            if not started:
                await reject(500, "INTERNAL_ERROR")
            else:
                raise
        finally:
            route = scope.get("route")
            path = getattr(route, "path", "unmatched")
            structlog.get_logger().info(
                "request",
                service=self.settings.app_name,
                environment=self.settings.app_env,
                method=scope.get("method", ""),
                path=path,
                statusCode=status,
                durationMs=round((time.monotonic() - start) * 1000, 2),
            )
            structlog.contextvars.clear_contextvars()
