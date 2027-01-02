import asyncio
from datetime import UTC, datetime
from time import monotonic

from app.core.exceptions import AppError


class Deadline:
    def __init__(self, deadline: str | None, default_seconds: float, max_seconds: float) -> None:
        seconds = default_seconds
        if deadline:
            try:
                value = datetime.fromisoformat(deadline.replace("Z", "+00:00"))
                if value.tzinfo is None or value.utcoffset() is None:
                    raise ValueError("timezone required")
                seconds = (value.astimezone(UTC) - datetime.now(UTC)).total_seconds()
            except ValueError as exc:
                raise AppError(400, "INVALID_DEADLINE", "Invalid deadline.") from exc
            if seconds <= 0:
                raise AppError(504, "DEADLINE_EXCEEDED", "Request deadline exceeded.")
            if seconds > max_seconds:
                raise AppError(400, "INVALID_DEADLINE", "Invalid deadline.")
        self.end = monotonic() + min(seconds, default_seconds)

    def remaining_seconds(self) -> float:
        return max(0.0, self.end - monotonic())

    def is_expired(self) -> bool:
        return self.remaining_seconds() <= 0

    def timeout_context(self) -> asyncio.Timeout:
        self.ensure_not_expired()
        return asyncio.timeout(self.remaining_seconds())

    def ensure_not_expired(self) -> None:
        if self.remaining_seconds() <= 0:
            raise AppError(504, "DEADLINE_EXCEEDED", "Request deadline exceeded.")
