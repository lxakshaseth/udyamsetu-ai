"""Dedicated bearer authentication for the monitoring endpoint."""

import hmac

from fastapi import APIRouter, Request
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from starlette.responses import Response

from app.core.exceptions import AppError

router = APIRouter()


@router.get("/metrics", include_in_schema=False)
async def metrics(request: Request) -> Response:
    headers = request.headers.getlist("authorization")
    configured = request.app.state.settings.metrics_auth_token.get_secret_value()
    value = headers[0] if len(headers) == 1 else ""
    expected = f"Bearer {configured}"
    if not configured or not hmac.compare_digest(value.encode("utf-8"), expected.encode("utf-8")):
        raise AppError(401, "AUTHENTICATION_REQUIRED", "Monitoring authentication required.")
    return Response(
        generate_latest(request.app.state.metrics.registry),
        headers={"Content-Type": CONTENT_TYPE_LATEST},
    )
