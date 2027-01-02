"""Record only actual attempts and provider-reported token usage."""

import asyncio
import time

from app.modules.llm.models import GenerationRequest, GenerationResult
from app.observability.metrics import Metrics
from app.providers.llm.base import StructuredProvider
from app.providers.llm.provider_errors import ProviderError


async def observed_generate(
    metrics: Metrics | None,
    provider: StructuredProvider,
    name: str,
    request: GenerationRequest,
    system: str,
    content: str,
) -> GenerationResult:
    if metrics is None:
        return await provider.generate(request, system, content)
    safe_name = name if name in {"groq", "gemini", "openai", "ollama"} else "other"
    started = time.monotonic()
    outcome = "error"
    try:
        result = await provider.generate(request, system, content)
        outcome = "success"
        usage = result.usage
        if usage.source == "PROVIDER_REPORTED":
            if type(usage.input_tokens) is int and usage.input_tokens >= 0:
                metrics.input_tokens.labels(safe_name).inc(usage.input_tokens)
            if type(usage.output_tokens) is int and usage.output_tokens >= 0:
                metrics.output_tokens.labels(safe_name).inc(usage.output_tokens)
        return result
    except asyncio.CancelledError:
        outcome = "cancelled"
        raise
    except ProviderError as exc:
        if exc.code == "PROVIDER_RATE_LIMITED":
            outcome = "rate_limited"
        elif exc.code == "PROVIDER_TIMEOUT":
            outcome = "timeout"
        raise
    finally:
        metrics.provider_requests.labels(safe_name, outcome).inc()
        metrics.provider_duration.labels(safe_name).observe(max(0, time.monotonic() - started))
