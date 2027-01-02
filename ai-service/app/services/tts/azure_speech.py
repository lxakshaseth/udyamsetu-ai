"""Azure Speech REST adapter. Requires explicit service and request authorization."""

import re
from dataclasses import dataclass, field
from xml.etree import ElementTree

import httpx

from app.core.exceptions import AppError
from app.services.tts.audio_validator import AudioInfo, validate_wav

_LOCALES = {"en": "en-IN", "hi": "hi-IN", "mr": "mr-IN"}


@dataclass(frozen=True)
class SpeechAudio:
    audio: bytes = field(repr=False)
    info: AudioInfo
    language: str
    voice: str
    content_type: str = "audio/wav"


class AzureSpeech:
    def __init__(
        self,
        region: str,
        key: str,
        voices: dict[str, str],
        *,
        remote_enabled: bool,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        if not re.fullmatch(r"[a-z0-9-]{1,40}", region) or not key or not voices:
            raise ValueError("Invalid speech provider configuration")
        for language, voice in voices.items():
            locale = _LOCALES.get(language)
            if not locale or not re.fullmatch(re.escape(locale) + r"-[A-Za-z0-9]+Neural", voice):
                raise ValueError("Invalid speech voice configuration")
        self.region, self._key, self.voices = region, key, dict(voices)
        self.remote_enabled = remote_enabled
        self.client = client or httpx.AsyncClient(
            timeout=30, follow_redirects=False, trust_env=False
        )

    async def synthesize(
        self, text: str, language: str, *, backend_authorized: bool
    ) -> SpeechAudio:
        if self.remote_enabled is not True or backend_authorized is not True:
            raise AppError(
                403, "TTS_PRIVACY_RESTRICTION", "Remote speech processing is not authorized."
            )
        voice = self.voices.get(language)
        if not voice:
            raise AppError(422, "TTS_VOICE_UNAVAILABLE", "A compatible voice is unavailable.")
        if not text.strip() or len(text) > 3000:
            raise AppError(422, "TTS_INPUT_INVALID", "Speech text is invalid.")
        if any(
            (ord(c) < 32 and c not in "\t\n\r")
            or 0xD800 <= ord(c) <= 0xDFFF
            or ord(c) in (0xFFFE, 0xFFFF)
            for c in text
        ):
            raise AppError(422, "TTS_INPUT_INVALID", "Speech text is invalid.")
        locale = _LOCALES[language]
        root = ElementTree.Element(
            "speak",
            {"version": "1.0", "xmlns": "http://www.w3.org/2001/10/synthesis", "xml:lang": locale},
        )
        ElementTree.SubElement(root, "voice", {"name": voice}).text = text
        body = ElementTree.tostring(root, encoding="utf-8")
        url = f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1"
        try:
            async with self.client.stream(
                "POST",
                url,
                content=body,
                headers={
                    "Ocp-Apim-Subscription-Key": self._key,
                    "Content-Type": "application/ssml+xml",
                    "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm",
                    "User-Agent": "UdyamSetuAI/1.0",
                    "Accept-Encoding": "identity",
                },
                follow_redirects=False,
            ) as response:
                if response.status_code in (401, 403):
                    raise AppError(
                        503, "TTS_CONFIGURATION_INVALID", "Speech provider is unavailable."
                    )
                if response.status_code == 429:
                    raise AppError(
                        429, "TTS_RATE_LIMITED", "Speech provider is unavailable.", retryable=True
                    )
                if response.status_code != 200:
                    raise AppError(
                        503,
                        "TTS_PROVIDER_UNAVAILABLE",
                        "Speech provider is unavailable.",
                        retryable=response.status_code >= 500,
                    )
                if response.headers.get("content-encoding", "identity").lower() != "identity":
                    raise AppError(502, "TTS_AUDIO_INVALID", "Speech audio is invalid.")
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(data) + len(chunk) > 5_242_880:
                        raise AppError(413, "TTS_AUDIO_TOO_LARGE", "Speech audio exceeds limits.")
                    data.extend(chunk)
            audio = bytes(data)
            return SpeechAudio(audio, validate_wav(audio), language, voice)
        except AppError:
            raise
        except httpx.TimeoutException:
            raise AppError(
                504, "TTS_TIMEOUT", "Speech synthesis timed out.", retryable=True
            ) from None
        except httpx.HTTPError:
            raise AppError(
                503, "TTS_PROVIDER_UNAVAILABLE", "Speech provider is unavailable.", retryable=True
            ) from None

    async def close(self) -> None:
        await self.client.aclose()
