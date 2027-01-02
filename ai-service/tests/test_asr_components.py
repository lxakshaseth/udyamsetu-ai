from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.core.exceptions import AppError
from app.services.asr.groq_whisper import GroqWhisper
from app.services.asr.number_normalizer import number_candidates
from app.services.asr.segment_processor import normalize_result
from app.services.asr.transcription_quality import quality_flags


def test_number_candidates_preserve_spans_and_corrections():
    text = "Das lakh, sorry do lakh; saadhe teen lakh and 1.5 lakh"
    candidates = number_candidates(text)
    assert [x.value for x in candidates] == [
        Decimal(1000000),
        Decimal(200000),
        Decimal(350000),
        Decimal(150000),
    ]
    assert all(text[x.start : x.end] == x.text for x in candidates)
    assert quality_flags(text) == {"POSSIBLE_CORRECTION", "AMBIGUOUS_NUMBER"}


@pytest.mark.parametrize("text", ["दस लाख नहीं दो लाख", "दहा लाख म्हणजे दोन लाख"])
def test_devanagari_correction_words_are_flagged(text):
    assert "POSSIBLE_CORRECTION" in quality_flags(text)


def test_segments_reject_invalid_times():
    raw = SimpleNamespace(
        text="some words",
        language="hi",
        duration=1,
        segments=[{"start": 0, "end": 2, "text": "words"}],
    )
    with pytest.raises(AppError):
        normalize_result(raw, "test", "model")


@pytest.mark.asyncio
async def test_remote_permission_checked_before_provider_call():
    call = AsyncMock()
    client = SimpleNamespace(
        audio=SimpleNamespace(transcriptions=SimpleNamespace(create=call)), close=AsyncMock()
    )
    provider = GroqWhisper(client, "test-model", False)
    with pytest.raises(AppError) as error:
        await provider.transcribe(b"synthetic", "audio.wav")
    assert error.value.code == "ASR_CONFIGURATION_ERROR"
    call.assert_not_awaited()


@pytest.mark.asyncio
async def test_mocked_groq_transcription():
    raw = SimpleNamespace(
        text="do lakh, sorry das lakh",
        language="hi",
        duration=2.0,
        segments=[{"start": 0.0, "end": 2.0, "text": "do lakh, sorry das lakh"}],
    )
    call = AsyncMock(return_value=raw)
    client = SimpleNamespace(
        audio=SimpleNamespace(transcriptions=SimpleNamespace(create=call)), close=AsyncMock()
    )
    result = await GroqWhisper(client, "test-model", True).transcribe(b"synthetic", "audio.wav")
    assert result.text == raw.text and result.segments[0].end_ms == 2000
    assert call.await_args.kwargs["response_format"] == "verbose_json"


@pytest.mark.asyncio
async def test_local_model_is_reused_and_generator_consumed(tmp_path):
    from app.services.asr.local_whisper import LocalWhisper

    loads = []

    def loader(path):
        loads.append(path)
        return SimpleNamespace(
            transcribe=lambda *args, **kwargs: (
                iter([SimpleNamespace(start=0.0, end=1.0, text="hello")]),
                SimpleNamespace(language="en", duration=1.0),
            )
        )

    provider = LocalWhisper(tmp_path, loader)
    first = await provider.transcribe(b"sample", "sample.wav")
    second = await provider.transcribe(b"sample", "sample.wav")
    assert first.text == second.text == "hello"
    assert len(loads) == 1
    await provider.close()


@pytest.mark.asyncio
async def test_download_pins_address_and_rejects_large_content(monkeypatch):
    import httpx

    from app.core.config import Settings
    from app.services.asr.audio_downloader import download_audio

    async def resolve(host):
        assert host == "storage.example.com"
        return ["93.184.216.34"]

    monkeypatch.setattr("app.services.asr.audio_downloader.resolve_public", resolve)
    settings = Settings(_env_file=None, trusted_file_hosts=["storage.example.com"])
    url = "https://storage.example.com/storage/v1/object/sign/udyamsetu-audio-temp/case/audio.wav?token=synthetic"

    def handle(request):
        assert request.url.host == "93.184.216.34"
        assert request.headers["host"] == "storage.example.com"
        assert request.extensions["sni_hostname"] == "storage.example.com"
        return httpx.Response(200, content=b"12345")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle), trust_env=False) as client:
        assert await download_audio(url, settings, client, 5) == b"12345"
        with pytest.raises(AppError) as error:
            await download_audio(url, settings, client, 4)
        assert error.value.code == "AUDIO_TOO_LARGE"


@pytest.mark.asyncio
async def test_private_dns_resolution_is_rejected(monkeypatch):
    import asyncio

    from app.services.asr.audio_downloader import resolve_public

    async def fake_resolve(*args, **kwargs):
        return [(0, 0, 0, "", ("127.0.0.1", 443))]

    monkeypatch.setattr(asyncio.get_running_loop(), "getaddrinfo", fake_resolve)
    with pytest.raises(AppError):
        await resolve_public("storage.example.com")


@pytest.mark.asyncio
async def test_missing_ffprobe_is_actionable(monkeypatch):
    from app.services.asr.audio_validator import inspect_audio

    monkeypatch.setattr("app.services.asr.audio_validator.shutil.which", lambda _: None)
    with pytest.raises(AppError) as error:
        await inspect_audio(b"synthetic", "audio/wav")
    assert error.value.code == "AUDIO_PROCESSOR_UNAVAILABLE"


def test_enabled_local_asr_endpoint_returns_contract_without_null_confidence(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    from app.core.config import Settings
    from app.factory import create_app
    from app.services.asr.audio_validator import AudioInfo
    from app.services.asr.base import Segment, Transcription
    from tests.contracts.test_internal_contracts import ASR, SECRET

    async def fake_download(*args):
        return b"synthetic audio"

    async def fake_inspect(*args):
        return AudioInfo(1.0, 16000, 1, "wav")

    monkeypatch.setattr("app.api.internal.download_audio", fake_download)
    monkeypatch.setattr("app.api.internal.inspect_audio", fake_inspect)
    config = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        asr_enabled=True,
        asr_local_processing_enabled=True,
        asr_local_model_directory=tmp_path,
        trusted_file_hosts=["storage.example.com"],
    )
    app = create_app(config)
    request = {
        **ASR,
        "audioReference": "https://storage.example.com/storage/v1/object/sign/udyamsetu-audio-temp/case/audio.wav?token=synthetic",
    }
    with TestClient(app) as client:
        app.state.local_asr.transcribe = AsyncMock(
            return_value=Transcription(
                "do lakh, sorry das lakh",
                "hi",
                (Segment(0, 1000, "do lakh, sorry das lakh"),),
                "local",
                "synthetic",
            )
        )
        assert client.post("/internal/asr", json=request).status_code == 401
        response = client.post(
            "/internal/asr", json=request, headers={"Authorization": f"Bearer {SECRET}"}
        )
        assert response.status_code == 200
        payload = response.json()
        assert payload["transcript"] == "do lakh, sorry das lakh"
        assert payload["language"] == "hi" and "confidence" not in payload
        assert payload["turnId"] == request["turnId"]
