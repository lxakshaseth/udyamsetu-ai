"""Optional local adapter. No model is downloaded by this module."""

import asyncio
from collections.abc import Callable
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from app.core.exceptions import AppError
from app.services.asr.base import Transcription
from app.services.asr.segment_processor import normalize_result


class LocalWhisper:
    def __init__(self, model_directory: Path, loader: Callable[[Path], Any] | None = None) -> None:
        self.model_directory = model_directory
        self.loader = loader or self._load
        self.model: Any = None
        self.lock = asyncio.Lock()

    @staticmethod
    def _load(path: Path) -> Any:
        # Supplying a complete local model and local_files_only prevents model downloads.
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]

        required = ("model.bin", "config.json", "tokenizer.json", "preprocessor_config.json")
        if not all((path / name).is_file() for name in required):
            raise ValueError("Local model files are incomplete")
        return WhisperModel(str(path), device="cpu", compute_type="int8", local_files_only=True)

    async def transcribe(self, audio: bytes, filename: str) -> Transcription:
        if not audio or len(audio) > 10 * 1024 * 1024:
            raise AppError(413, "AUDIO_TOO_LARGE", "Invalid audio size.")
        # The lock bounds initialization and inference. Shield and await a cancelled worker:
        # a native inference thread cannot be killed safely by asyncio cancellation.
        async with self.lock:
            worker = asyncio.create_task(asyncio.to_thread(self._transcribe, audio))
            try:
                return await asyncio.shield(worker)
            except asyncio.CancelledError:
                try:
                    await worker
                except Exception:
                    pass
                raise
            except AppError:
                raise
            except Exception:
                raise AppError(
                    503, "ASR_PROVIDER_UNAVAILABLE", "Local speech provider unavailable."
                ) from None

    def _transcribe(self, audio: bytes) -> Transcription:
        if self.model is None:
            self.model = self.loader(self.model_directory)
        segments, info = self.model.transcribe(BytesIO(audio), task="transcribe", vad_filter=True)
        materialized = list(segments)
        response = SimpleNamespace(
            text="".join(item.text for item in materialized),
            language=info.language,
            duration=info.duration,
            segments=materialized,
        )
        return normalize_result(response, "local", self.model_directory.name)

    async def close(self) -> None:
        async with self.lock:
            self.model = None
