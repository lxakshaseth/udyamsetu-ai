from dataclasses import dataclass, field
from typing import Protocol


@dataclass(frozen=True)
class Segment:
    start_ms: int
    end_ms: int
    text: str = field(repr=False)

    def __post_init__(self) -> None:
        if self.start_ms < 0 or self.end_ms < self.start_ms:
            raise ValueError("Invalid segment timestamps")


@dataclass(frozen=True)
class Transcription:
    text: str = field(repr=False)
    language: str | None
    segments: tuple[Segment, ...]
    provider: str
    model: str
    duration_ms: int | None = None


class SpeechProvider(Protocol):
    async def transcribe(self, audio: bytes, filename: str) -> Transcription: ...
    async def close(self) -> None: ...
