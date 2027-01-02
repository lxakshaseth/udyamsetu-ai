import asyncio
from dataclasses import dataclass
from time import monotonic

from app.providers.llm.provider_errors import ProviderError


@dataclass(frozen=True)
class CircuitTicket:
    epoch: int
    probe: bool


class CircuitBreaker:
    def __init__(self, threshold: int, recovery_seconds: float) -> None:
        self.threshold = threshold
        self.recovery_seconds = recovery_seconds
        self.failures = 0
        self.opened_at: float | None = None
        self.probing = False
        self.epoch = 0
        self.lock = asyncio.Lock()

    async def enter(self) -> CircuitTicket:
        async with self.lock:
            if self.opened_at is None:
                return CircuitTicket(self.epoch, False)
            if monotonic() - self.opened_at < self.recovery_seconds or self.probing:
                raise ProviderError("PROVIDER_CIRCUIT_OPEN")
            self.probing = True
            return CircuitTicket(self.epoch, True)

    async def success(self, ticket: CircuitTicket) -> None:
        async with self.lock:
            if ticket.epoch != self.epoch:
                return
            self.failures = 0
            self.opened_at = None
            self.probing = False
            if ticket.probe:
                self.epoch += 1

    async def failure(self, ticket: CircuitTicket, transient: bool) -> None:
        async with self.lock:
            if ticket.epoch != self.epoch:
                return
            if transient:
                self.failures += 1
            if ticket.probe or (transient and self.failures >= self.threshold):
                self.opened_at = monotonic()
                self.probing = False
                self.epoch += 1

    async def cancel(self, ticket: CircuitTicket) -> None:
        async with self.lock:
            if ticket.epoch == self.epoch and ticket.probe:
                self.opened_at = monotonic()
                self.probing = False
                self.epoch += 1
