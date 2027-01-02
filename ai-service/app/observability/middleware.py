"""ASGI instrumentation using fixed labels, never raw paths or request content."""

import time

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.observability.metrics import Metrics

_ROUTES = {
    "/health",
    "/health/live",
    "/health/ready",
    "/internal/asr",
    "/internal/facts",
    "/internal/document",
    "/internal/rank",
    "/internal/explain",
    "/internal/embeddings",
    "/internal/tts",
    "/internal/conversation",
    "/v1/facts/extract",
}
_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}


class MetricsMiddleware:
    def __init__(self, app: ASGIApp, metrics: Metrics) -> None:
        self.app = app
        self.metrics = metrics

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope.get("path") == "/metrics":
            await self.app(scope, receive, send)
            return
        raw_path = scope.get("path", "")
        route = raw_path if raw_path in _ROUTES else "other"
        raw_method = scope.get("method", "")
        method = raw_method if raw_method in _METHODS else "OTHER"
        start = time.monotonic()
        status = 500
        self.metrics.active.inc()

        async def capture(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, capture)
        finally:
            status_class = f"{status // 100}xx" if 100 <= status <= 599 else "other"
            self.metrics.requests.labels(route, method, status_class).inc()
            self.metrics.duration.labels(route, method).observe(max(0, time.monotonic() - start))
            if status >= 400:
                self.metrics.errors.labels(route, method, status_class).inc()
            self.metrics.active.dec()
