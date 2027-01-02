import wave
from io import BytesIO

import httpx
import pytest

from app.core.exceptions import AppError
from app.services.tts.audio_validator import validate_wav
from app.services.tts.azure_speech import AzureSpeech


def sample_wav(silent=False):
    output = BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(24000)
        audio.writeframes((b"\x00\x00" if silent else b"\x01\x00") * 2400)
    return output.getvalue()


def test_wav_validation_rejects_silence_and_truncation():
    assert validate_wav(sample_wav()).duration_ms == 100
    for audio in (b"", sample_wav(True), sample_wav()[:-10], b"not audio"):
        with pytest.raises(AppError):
            validate_wav(audio)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("language", "voice"),
    [("en", "en-IN-TestNeural"), ("hi", "hi-IN-TestNeural"), ("mr", "mr-IN-TestNeural")],
)
async def test_mocked_azure_adapter_uses_escaped_text_and_validates_audio(language, voice):
    def handler(request):
        assert request.url.host == "centralindia.tts.speech.microsoft.com"
        assert request.headers["x-microsoft-outputformat"] == "riff-24khz-16bit-mono-pcm"
        assert b"&lt;break" in request.content and b"<break" not in request.content
        return httpx.Response(200, content=sample_wav())

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), trust_env=False)
    provider = AzureSpeech(
        "centralindia", "synthetic-key", {language: voice}, remote_enabled=True, client=client
    )
    result = await provider.synthesize("Example <break/> & 3", language, backend_authorized=True)
    assert result.content_type == "audio/wav" and result.info.duration_ms == 100
    assert "Example" not in repr(result)
    await provider.close()


@pytest.mark.asyncio
async def test_remote_processing_requires_both_authorizations():
    def handler(request):
        raise AssertionError("Network must not be called")

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), trust_env=False)
    for enabled, authorized in [(False, True), (True, False)]:
        provider = AzureSpeech(
            "centralindia",
            "synthetic",
            {"en": "en-IN-TestNeural"},
            remote_enabled=enabled,
            client=client,
        )
        with pytest.raises(AppError) as error:
            await provider.synthesize("example", "en", backend_authorized=authorized)
        assert error.value.code == "TTS_PRIVACY_RESTRICTION"
    await client.aclose()


@pytest.mark.asyncio
async def test_provider_error_is_sanitized():
    client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: httpx.Response(401, text="private"))
    )
    provider = AzureSpeech(
        "centralindia", "synthetic", {"en": "en-IN-TestNeural"}, remote_enabled=True, client=client
    )
    with pytest.raises(AppError) as error:
        await provider.synthesize("sensitive words", "en", backend_authorized=True)
    assert error.value.code == "TTS_CONFIGURATION_INVALID"
    assert "sensitive" not in str(error.value) and "private" not in str(error.value)
    await provider.close()


def test_azure_configuration_is_opt_in_and_requires_privacy_and_voice():
    from pydantic import ValidationError

    from app.core.config import Settings

    assert Settings(_env_file=None).tts_azure_enabled is False
    with pytest.raises(ValidationError):
        Settings(_env_file=None, tts_enabled=True, tts_azure_enabled=True)
    settings = Settings(
        _env_file=None,
        tts_enabled=True,
        tts_azure_enabled=True,
        tts_remote_processing_enabled=True,
        azure_speech_region="centralindia",
        azure_speech_key="synthetic",
        tts_azure_voice_en="en-IN-TestNeural",
    )
    assert settings.tts_azure_enabled
    assert "synthetic" not in repr(settings)


@pytest.mark.asyncio
async def test_invalid_provider_audio_and_rate_limit_are_typed():
    for status, content, expected in [
        (200, b"not-wave", "TTS_AUDIO_INVALID"),
        (429, b"private", "TTS_RATE_LIMITED"),
    ]:
        client = httpx.AsyncClient(
            transport=httpx.MockTransport(
                lambda request, status=status, content=content: httpx.Response(
                    status, content=content
                )
            )
        )
        provider = AzureSpeech(
            "centralindia",
            "synthetic",
            {"en": "en-IN-TestNeural"},
            remote_enabled=True,
            client=client,
        )
        with pytest.raises(AppError) as error:
            await provider.synthesize("Hello", "en", backend_authorized=True)
        assert error.value.code == expected
        await provider.close()


def test_voice_locale_and_provider_origin_are_restricted():
    with pytest.raises(ValueError):
        AzureSpeech("example.com", "synthetic", {"en": "en-IN-TestNeural"}, remote_enabled=True)
    with pytest.raises(ValueError):
        AzureSpeech("centralindia", "synthetic", {"hi": "en-IN-TestNeural"}, remote_enabled=True)


@pytest.mark.asyncio
async def test_compressed_provider_output_is_rejected_before_decoding():
    import gzip

    client = httpx.AsyncClient(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(
                200, headers={"content-encoding": "gzip"}, content=gzip.compress(b"ignored")
            )
        )
    )
    provider = AzureSpeech(
        "centralindia", "synthetic", {"en": "en-IN-TestNeural"}, remote_enabled=True, client=client
    )
    with pytest.raises(AppError) as error:
        await provider.synthesize("Hello", "en", backend_authorized=True)
    assert error.value.code == "TTS_AUDIO_INVALID"
    await provider.close()
