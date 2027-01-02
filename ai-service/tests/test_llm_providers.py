from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from pydantic import BaseModel, ConfigDict

from app.core.config import Settings
from app.core.deadlines import Deadline
from app.core.exceptions import AppError
from app.modules.llm.circuit_breaker import CircuitBreaker
from app.modules.llm.models import GenerationRequest, GenerationResult
from app.modules.llm.orchestrator import LLMOrchestrator
from app.modules.llm.structured_generation import parse_json
from app.providers.llm.gemini_provider import GeminiProvider
from app.providers.llm.groq_provider import GroqProvider
from app.providers.llm.ollama_provider import OllamaProvider
from app.providers.llm.openai_provider import OpenAIProvider
from app.providers.llm.provider_errors import ProviderError
from app.providers.llm.provider_registry import ProviderRegistry
from app.schemas.contracts import ProviderPolicy


class Output(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sites: int


def request(local=False):
    return GenerationRequest(
        uuid4(),
        uuid4(),
        uuid4(),
        "FACT_EXTRACTION",
        "facts-v1",
        "synthetic input",
        "synthetic context",
        Output,
        ProviderPolicy(
            primary_provider="groq",
            allowed_providers=["groq", "ollama"],
            operation="FACT_EXTRACTION",
            local_fallback_allowed=local,
        ),
        Deadline(None, 5, 5),
        100,
    )


def test_strict_json():
    assert parse_json('{"sites":2}', Output).sites == 2
    for text in (
        '{"sites":2,"sites":3}',
        '{"sites":"2"}',
        '{"sites":NaN}',
        '{"sites":2,"extra":1}',
    ):
        with pytest.raises(ProviderError):
            parse_json(text, Output)


@pytest.mark.asyncio
async def test_mocked_groq():
    create = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop", message=SimpleNamespace(content='{"sites":2}')
                )
            ],
            usage=SimpleNamespace(prompt_tokens=3, completion_tokens=2, total_tokens=5),
        )
    )
    client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create)), close=AsyncMock()
    )
    provider = GroqProvider("test-model", "synthetic", client)
    result = await provider.generate(request(), "system", "data")
    assert result.output.sites == 2 and result.usage.total_tokens == 5
    assert create.await_args.kwargs["response_format"] == {"type": "json_object"}
    await provider.close()


@pytest.mark.asyncio
async def test_mocked_openai():
    parse = AsyncMock(
        return_value=SimpleNamespace(status="completed", output_parsed=Output(sites=2), usage=None)
    )
    client = SimpleNamespace(responses=SimpleNamespace(parse=parse), close=AsyncMock())
    provider = OpenAIProvider("test-model", "synthetic", client)
    assert (await provider.generate(request(), "system", "data")).output.sites == 2
    assert parse.await_args.kwargs["text_format"] is Output
    await provider.close()


@pytest.mark.asyncio
async def test_mocked_gemini():
    generate = AsyncMock(
        return_value=SimpleNamespace(
            candidates=[SimpleNamespace(finish_reason="STOP")],
            text='{"sites":2}',
            usage_metadata=None,
        )
    )
    client = SimpleNamespace(
        aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate), aclose=AsyncMock())
    )
    provider = GeminiProvider("test-model", "synthetic", client)
    assert (await provider.generate(request(), "system", "data")).output.sites == 2
    assert generate.await_args.kwargs["config"].response_mime_type == "application/json"
    await provider.close()


@pytest.mark.asyncio
async def test_mocked_ollama():
    def handler(req):
        assert req.url.host == "localhost" and req.url.path == "/api/chat"
        return httpx.Response(
            200, json={"done": True, "done_reason": "stop", "message": {"content": '{"sites":2}'}}
        )

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    provider = OllamaProvider("test-model", "http://localhost:11434", client)
    assert (await provider.generate(request(), "system", "data")).output.sites == 2
    await provider.close()
    with pytest.raises(ValueError):
        OllamaProvider("test-model", "http://example.com")


@pytest.mark.asyncio
async def test_circuit_ignores_stale_completions():
    circuit = CircuitBreaker(1, 0)
    old = await circuit.enter()
    failed = await circuit.enter()
    await circuit.failure(failed, True)
    probe = await circuit.enter()
    await circuit.success(old)
    with pytest.raises(ProviderError):
        await circuit.enter()
    await circuit.success(probe)
    assert not (await circuit.enter()).probe


@pytest.mark.asyncio
async def test_policy_allows_only_explicit_fallback():
    settings = Settings(
        _env_file=None,
        llm_enabled=True,
        groq_enabled=True,
        groq_model="test-model",
        groq_api_key="synthetic-key",
        ollama_enabled=True,
        ollama_model="test-model",
        allowed_llm_providers=["groq", "ollama"],
        local_fallback_enabled=True,
        llm_max_transient_retries=0,
    )
    registry = ProviderRegistry(Settings(_env_file=None))
    primary = SimpleNamespace(
        generate=AsyncMock(side_effect=ProviderError("PROVIDER_UNAVAILABLE", retryable=True))
    )
    fallback = SimpleNamespace(
        generate=AsyncMock(return_value=GenerationResult("ollama", "test-model", Output(sites=2)))
    )
    registry.providers = {"groq": primary, "ollama": fallback}
    orchestrator = LLMOrchestrator(settings, registry)
    with pytest.raises(AppError):
        await orchestrator.generate(request())
    fallback.generate.assert_not_awaited()
    result = await orchestrator.generate(request(local=True))
    assert result.provider == "ollama" and result.attempts == 2


@pytest.mark.asyncio
async def test_disabled_registry():
    registry = ProviderRegistry(Settings(_env_file=None))
    assert registry.providers == {}
    await registry.close()
