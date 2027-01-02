"""Validation of bounded, non-silent 24 kHz PCM WAV output."""

import array
import sys
import wave
from dataclasses import dataclass
from io import BytesIO

from app.core.exceptions import AppError


@dataclass(frozen=True)
class AudioInfo:
    duration_ms: int
    sample_rate: int
    byte_length: int


def validate_wav(audio: bytes, max_bytes: int = 5_242_880) -> AudioInfo:
    if not audio:
        raise AppError(502, "TTS_AUDIO_EMPTY", "Speech audio is empty.")
    if len(audio) > max_bytes:
        raise AppError(413, "TTS_AUDIO_TOO_LARGE", "Speech audio exceeds limits.")
    try:
        with wave.open(BytesIO(audio), "rb") as sound:
            if (
                sound.getcomptype() != "NONE"
                or sound.getnchannels() != 1
                or sound.getsampwidth() != 2
                or sound.getframerate() != 24000
            ):
                raise ValueError("Unexpected audio format")
            frames = sound.getnframes()
            if frames < 2400 or frames > 180 * 24000:
                raise ValueError("Invalid duration")
            samples = sound.readframes(frames)
            if len(samples) != frames * 2:
                raise ValueError("Truncated audio")
            values = array.array("h")
            values.frombytes(samples)
            if sys.byteorder != "little":
                values.byteswap()
            if not any(values):
                raise ValueError("Silent audio")
            return AudioInfo(round(frames * 1000 / 24000), 24000, len(audio))
    except (wave.Error, EOFError, ValueError):
        raise AppError(502, "TTS_AUDIO_INVALID", "Speech audio is invalid.") from None
