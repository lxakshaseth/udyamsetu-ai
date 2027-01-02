"""Inspect bytes with FFprobe without invoking a shell or allowing network protocols."""

import asyncio
import json
import math
import shutil
from dataclasses import dataclass

from app.core.exceptions import AppError


@dataclass(frozen=True)
class AudioInfo:
    duration_seconds: float
    sample_rate: int
    channels: int
    format_name: str


async def inspect_audio(audio: bytes, mime: str | None, timeout_seconds: float = 10) -> AudioInfo:
    executable = shutil.which("ffprobe")
    if not executable:
        raise AppError(503, "AUDIO_PROCESSOR_UNAVAILABLE", "Audio inspection is unavailable.")
    try:
        proc = await asyncio.create_subprocess_exec(
            executable,
            "-v",
            "error",
            "-protocol_whitelist",
            "pipe",
            "-show_entries",
            "format=format_name,duration:stream=codec_type,sample_rate,channels,duration",
            "-of",
            "json",
            "-i",
            "pipe:0",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            async with asyncio.timeout(timeout_seconds):
                output, _ = await proc.communicate(input=audio)
        except BaseException:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            raise
        if proc.returncode or len(output) > 65536:
            raise ValueError("invalid media")
        parsed = json.loads(output)
        streams = [item for item in parsed["streams"] if item.get("codec_type") == "audio"]
        if len(streams) != 1:
            raise ValueError("invalid audio streams")
        stream = streams[0]
        formats = set(parsed["format"]["format_name"].split(","))
        supported = {"wav", "mp3", "matroska", "webm", "mov", "mp4", "m4a", "ogg"}
        if not formats & supported:
            raise ValueError("unsupported container")
        expected = {
            "audio/wav": {"wav"},
            "audio/mpeg": {"mp3"},
            "audio/webm": {"webm", "matroska"},
            "audio/mp4": {"mov", "mp4", "m4a"},
            "audio/ogg": {"ogg"},
        }
        if mime and not formats & expected.get(mime, set()):
            raise ValueError("mime mismatch")
        duration = float(parsed["format"].get("duration") or stream.get("duration"))
        rate = int(stream["sample_rate"])
        channels = int(stream["channels"])
        if (
            not math.isfinite(duration)
            or duration <= 0
            or duration > 60
            or not 8000 <= rate <= 192000
            or not 1 <= channels <= 8
        ):
            raise ValueError("invalid media limits")
        return AudioInfo(duration, rate, channels, sorted(formats & supported)[0])
    except AppError:
        raise
    except TimeoutError:
        raise AppError(504, "AUDIO_PROCESSING_FAILED", "Audio inspection timed out.") from None
    except (OSError, ValueError, TypeError, KeyError, json.JSONDecodeError):
        raise AppError(422, "AUDIO_CORRUPTED", "Audio could not be inspected.") from None
