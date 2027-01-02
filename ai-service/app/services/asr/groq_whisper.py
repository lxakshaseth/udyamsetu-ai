from groq import AsyncGroq

from app.core.exceptions import AppError
from app.providers.llm.provider_errors import normalize_exception
from app.services.asr.base import Transcription
from app.services.asr.segment_processor import normalize_result


class GroqWhisper:
    """Internal adapter: caller must enforce explicit authorization before invocation."""

    def __init__(self, client: AsyncGroq, model: str, remote_authorized: bool) -> None:
        self.client = client
        self.model = model
        self.remote_authorized = remote_authorized

    async def transcribe(self, audio: bytes, filename: str) -> Transcription:
        if not self.remote_authorized:
            raise AppError(403, "ASR_CONFIGURATION_ERROR", "Remote processing is not authorized.")
        if not audio or len(audio) > 10 * 1024 * 1024:
            raise AppError(413, "AUDIO_TOO_LARGE", "Invalid audio size.")
        try:
            response = await self.client.audio.transcriptions.create(
                file=(filename, audio),
                model=self.model,
                response_format="verbose_json",
                timestamp_granularities=["segment"],
                timeout=60,
            )
            return normalize_result(response, "groq", self.model)
        except AppError:
            raise
        except Exception as exc:
            error = normalize_exception(exc)
            raise AppError(
                503,
                "ASR_PROVIDER_UNAVAILABLE",
                "Speech provider unavailable.",
                retryable=error.retryable,
            ) from None

    async def close(self) -> None:
        await self.client.close()
