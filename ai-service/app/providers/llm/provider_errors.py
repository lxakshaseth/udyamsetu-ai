import httpx


class ProviderError(Exception):
    def __init__(
        self, code: str, *, retryable: bool = False, retry_after: float | None = None
    ) -> None:
        self.code = code
        self.retryable = retryable
        self.retry_after = retry_after
        super().__init__(code)


def normalize_exception(exc: Exception) -> ProviderError:
    response = getattr(exc, "response", None)
    status = getattr(exc, "status_code", None) or getattr(response, "status_code", None)
    if status is None:
        status = getattr(exc, "code", None)
    if status in (401, 403):
        return ProviderError("PROVIDER_AUTHENTICATION_FAILED")
    if status == 429:
        retry_after = None
        headers = getattr(response, "headers", None)
        if headers is not None:
            try:
                retry_after = float(headers.get("retry-after", ""))
                if not 0 <= retry_after <= 60:
                    retry_after = None
            except (TypeError, ValueError):
                pass
        return ProviderError("PROVIDER_RATE_LIMITED", retryable=True, retry_after=retry_after)
    if status in (502, 503, 504):
        return ProviderError("PROVIDER_UNAVAILABLE", retryable=True)
    if status == 404:
        return ProviderError("PROVIDER_MODEL_UNAVAILABLE")
    if (
        isinstance(exc, (TimeoutError, httpx.TimeoutException))
        or type(exc).__name__ == "APITimeoutError"
    ):
        return ProviderError("PROVIDER_TIMEOUT", retryable=True)
    if (
        isinstance(exc, (ConnectionError, OSError, httpx.NetworkError))
        or type(exc).__name__ == "APIConnectionError"
    ):
        return ProviderError("PROVIDER_UNAVAILABLE", retryable=True)
    return ProviderError("PROVIDER_REQUEST_INVALID")
