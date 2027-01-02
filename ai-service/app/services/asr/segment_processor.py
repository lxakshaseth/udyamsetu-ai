import math
from typing import Any

from app.core.exceptions import AppError
from app.services.asr.base import Segment, Transcription


def normalize_result(raw: Any, provider: str, model: str) -> Transcription:
    """Validate provider output without inventing language, confidence or timestamps."""
    text = getattr(raw, "text", None)
    if not isinstance(text, str) or not text.strip() or len(text) > 50000:
        raise AppError(502, "ASR_EMPTY_TRANSCRIPT", "Transcription was unavailable.")
    language = getattr(raw, "language", None)
    if language not in ("en", "hi", "mr"):
        language = None
    duration = getattr(raw, "duration", None)
    duration_ms = None
    if isinstance(duration, (int, float)) and not isinstance(duration, bool):
        if not math.isfinite(duration) or duration < 0 or duration > 60:
            raise AppError(502, "ASR_TRANSCRIPTION_FAILED", "Invalid provider response.")
        duration_ms = round(duration * 1000)
    segments: list[Segment] = []
    last_start = 0
    raw_segments = getattr(raw, "segments", None) or []
    if not isinstance(raw_segments, list) or len(raw_segments) > 1000:
        raise AppError(502, "ASR_TRANSCRIPTION_FAILED", "Invalid provider response.")
    for item in raw_segments:
        start = getattr(item, "start", None) if not isinstance(item, dict) else item.get("start")
        end = getattr(item, "end", None) if not isinstance(item, dict) else item.get("end")
        content = getattr(item, "text", None) if not isinstance(item, dict) else item.get("text")
        if (
            isinstance(start, bool)
            or isinstance(end, bool)
            or not isinstance(start, (float, int))
            or not isinstance(end, (float, int))
            or not math.isfinite(start)
            or not math.isfinite(end)
            or start < 0
            or end < start
            or not isinstance(content, str)
            or len(content) > 50000
        ):
            raise AppError(502, "ASR_TRANSCRIPTION_FAILED", "Invalid provider response.")
        segment = Segment(round(start * 1000), round(end * 1000), content)
        if segment.start_ms < last_start or (
            duration_ms is not None and segment.end_ms > duration_ms
        ):
            raise AppError(502, "ASR_TRANSCRIPTION_FAILED", "Invalid provider response.")
        last_start = segment.start_ms
        segments.append(segment)
    return Transcription(text, language, tuple(segments), provider, model, duration_ms)
