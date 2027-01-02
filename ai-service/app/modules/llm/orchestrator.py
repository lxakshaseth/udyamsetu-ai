import asyncio
import json
import random
from dataclasses import replace

from app.core.config import Settings
from app.core.exceptions import AppError
from app.modules.llm.circuit_breaker import CircuitBreaker
from app.modules.llm.models import GenerationRequest, GenerationResult
from app.modules.llm.token_manager import validate_budget
from app.observability.metrics import Metrics
from app.observability.provider_metrics import observed_generate
from app.prompts.registry import render_prompt
from app.providers.llm.provider_errors import ProviderError
from app.providers.llm.provider_registry import ProviderRegistry
from app.services.request_validation import validate_provider


class LLMOrchestrator:
    """Internal infrastructure only; not registered as an HTTP operation."""

    def __init__(
        self, settings: Settings, registry: ProviderRegistry, metrics: Metrics | None = None
    ) -> None:
        self.settings = settings
        self.registry = registry
        self.metrics = metrics
        self.semaphore = asyncio.Semaphore(settings.max_concurrent_llm_requests)
        self.provider_limits = {
            name: asyncio.Semaphore(settings.max_concurrent_llm_requests)
            for name in registry.providers
        }
        self.breakers = {
            name: CircuitBreaker(
                settings.llm_circuit_failure_threshold, settings.llm_circuit_reset_seconds
            )
            for name in registry.providers
        }

    async def generate(self, request: GenerationRequest) -> GenerationResult:
        if not self.settings.llm_enabled:
            raise AppError(503, "LLM_DISABLED", "LLM processing is disabled.")
        validate_provider(request.policy, request.operation, self.settings)
        if request.policy.primary_provider != self.settings.primary_llm_provider:
            raise AppError(403, "PROVIDER_NOT_ALLOWED", "Provider is not authorized.")
        validate_budget(request, self.settings)
        try:
            system, input_data = render_prompt(request)
        except ValueError:
            raise AppError(
                422, "INVALID_REQUEST_PAYLOAD", "Invalid operation configuration."
            ) from None
        schema_text = json.dumps(request.response_schema.model_json_schema(), ensure_ascii=False)
        if len(schema_text.encode("utf-8")) > 20000:
            raise AppError(422, "TOKEN_BUDGET_EXCEEDED", "Schema exceeds configured limit.")
        # Conservative byte-based estimate, not a provider tokenizer or a guarantee.
        estimated = len((system + input_data + schema_text).encode("utf-8"))
        if estimated + request.max_output_tokens > self.settings.llm_max_context_tokens:
            raise AppError(
                422, "TOKEN_BUDGET_EXCEEDED", "Request exceeds configured context budget."
            )
        allowed = set(request.policy.allowed_providers) & set(self.settings.allowed_llm_providers)
        primary = self.settings.primary_llm_provider
        order = [primary]
        for candidate in self.settings.llm_fallback_order:
            if candidate == primary or candidate not in allowed:
                continue
            if candidate == "ollama" and not (
                request.policy.local_fallback_allowed and self.settings.local_fallback_enabled
            ):
                continue
            if candidate != "ollama" and not (
                request.policy.external_fallback_allowed and self.settings.external_fallback_enabled
            ):
                continue
            order.append(candidate)
        request.deadline.ensure_not_expired()
        attempts = 0
        last_error = ProviderError("NO_AUTHORIZED_PROVIDER_AVAILABLE")
        provider_visits = 0
        for name in order:
            provider = self.registry.providers.get(name)
            if provider is None or name not in allowed:
                continue
            if provider_visits and self.metrics is not None:
                self.metrics.provider_fallbacks.labels(name).inc()
            provider_visits += 1
            for attempt in range(self.settings.llm_max_transient_retries + 1):
                request.deadline.ensure_not_expired()
                breaker = self.breakers[name]
                try:
                    probe = await breaker.enter()
                except ProviderError as exc:
                    last_error = exc
                    break
                try:
                    attempts += 1
                    async with request.deadline.timeout_context():
                        async with self.semaphore, self.provider_limits[name]:
                            result = await observed_generate(
                                self.metrics, provider, name, request, system, input_data
                            )
                    await breaker.success(probe)
                    return replace(result, attempts=attempts)
                except asyncio.CancelledError:
                    await breaker.cancel(probe)
                    raise
                except TimeoutError:
                    await breaker.failure(probe, True)
                    raise AppError(504, "DEADLINE_EXCEEDED", "Request deadline exceeded.") from None
                except ProviderError as exc:
                    await breaker.failure(probe, exc.retryable)
                    last_error = exc
                    if not exc.retryable or attempt >= self.settings.llm_max_transient_retries:
                        break
                    if (
                        exc.retry_after is not None
                        and exc.retry_after > self.settings.llm_max_backoff_seconds
                    ):
                        break
                    delay = min(
                        self.settings.llm_max_backoff_seconds,
                        self.settings.llm_initial_backoff_seconds * 2**attempt,
                    )
                    delay = max(random.uniform(delay / 2, delay), exc.retry_after or 0)
                    if delay >= request.deadline.remaining_seconds():
                        raise AppError(
                            504, "DEADLINE_EXCEEDED", "Request deadline exceeded."
                        ) from None
                    await asyncio.sleep(delay)
                except Exception:
                    await breaker.failure(probe, False)
                    raise AppError(
                        502, "PROVIDER_RESPONSE_INVALID", "Provider request failed."
                    ) from None
            # Fallback is limited to temporary provider failures.
            if not last_error.retryable and last_error.code != "PROVIDER_CIRCUIT_OPEN":
                break
        raise AppError(
            503, last_error.code, "Authorized provider unavailable.", retryable=last_error.retryable
        )
