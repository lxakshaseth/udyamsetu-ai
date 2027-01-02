from collections.abc import Mapping

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, retryable: bool = False) -> None:
        self.status, self.code, self.message, self.retryable = status, code, message, retryable
        super().__init__(code)


def error_response(
    request: Request,
    status: int,
    code: str,
    message: str,
    *,
    headers: Mapping[str, str] | None = None,
    details: list[dict[str, str]] | None = None,
    retryable: bool | None = None,
) -> JSONResponse:
    error: dict[str, str | bool | list[dict[str, str]]] = {"code": code, "message": message}
    if retryable is not None:
        error["retryable"] = retryable
    if details is not None:
        error["details"] = details
    content: dict[str, object] = {
        "success": False,
        "error": error,
        "requestId": getattr(request.state, "request_id", ""),
        "schemaVersion": "1.0",
    }
    correlation = getattr(request.state, "correlation_id", None)
    if correlation:
        content["correlationId"] = correlation
    return JSONResponse(status_code=status, content=content, headers=headers)


async def app_error_handler(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, AppError):
        return error_response(request, 500, "INTERNAL_ERROR", "Request could not be completed.")
    return error_response(request, exc.status, exc.code, exc.message, retryable=exc.retryable)


async def http_error_handler(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, HTTPException):
        return error_response(request, 500, "INTERNAL_ERROR", "Request could not be completed.")
    codes = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 413: "PAYLOAD_TOO_LARGE"}
    return error_response(
        request,
        exc.status_code,
        codes.get(exc.status_code, "HTTP_ERROR"),
        "Request could not be completed.",
        headers=exc.headers,
    )


async def validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, RequestValidationError):
        return error_response(request, 500, "INTERNAL_ERROR", "Request could not be completed.")
    # Never include input values or attacker-controlled field names.
    return error_response(
        request,
        422,
        "VALIDATION_ERROR",
        "The request contains invalid fields.",
        details=[{"field": "request", "message": "Invalid value"}],
    )
