import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from app.core.config import Settings
from app.core.deadlines import Deadline
from app.core.exceptions import AppError


class ConcurrencyService:
    def __init__(self, settings: Settings) -> None:
        self.global_limit = asyncio.Semaphore(settings.max_concurrent_requests)
        self.groups = {
            "llm": asyncio.Semaphore(settings.max_concurrent_llm_requests),
            "asr": asyncio.Semaphore(settings.max_concurrent_asr_requests),
            "document": asyncio.Semaphore(settings.max_concurrent_document_requests),
        }
        self.wait_seconds = settings.capacity_wait_seconds

    @asynccontextmanager
    async def acquire(self, group: str, deadline: Deadline) -> AsyncIterator[None]:
        acquired_global = False
        acquired_group = False
        try:
            deadline.ensure_not_expired()
            try:
                async with asyncio.timeout(min(deadline.remaining_seconds(), self.wait_seconds)):
                    await self.global_limit.acquire()
                    acquired_global = True
                    await self.groups[group].acquire()
                    acquired_group = True
            except TimeoutError as exc:
                deadline.ensure_not_expired()
                raise AppError(
                    429,
                    "CONCURRENCY_LIMIT_EXCEEDED",
                    "Service capacity unavailable.",
                    retryable=True,
                ) from exc
            deadline.ensure_not_expired()
            yield
        finally:
            if acquired_group:
                self.groups[group].release()
            if acquired_global:
                self.global_limit.release()
