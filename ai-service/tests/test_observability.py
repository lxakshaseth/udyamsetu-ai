import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.factory import create_app

MONITOR_TOKEN = "m" * 32
SERVICE_TOKEN = "s" * 32


def settings(tmp_path, **kwargs):
    return Settings(_env_file=None, app_env="test", temp_directory=tmp_path, **kwargs)


def test_monitoring_is_disabled_by_default(tmp_path):
    with TestClient(create_app(settings(tmp_path))) as client:
        assert client.get("/metrics").status_code == 404


def test_separate_credential_and_private_labels(tmp_path):
    config = settings(
        tmp_path,
        metrics_enabled=True,
        metrics_auth_token=MONITOR_TOKEN,
        internal_api_enabled=True,
        ai_service_secret=SERVICE_TOKEN,
    )
    with TestClient(create_app(config)) as client:
        assert client.get("/metrics").status_code == 401
        assert (
            client.get("/metrics", headers={"Authorization": f"Bearer {SERVICE_TOKEN}"}).status_code
            == 401
        )
        assert client.get("/health/live?private=secret-query").status_code == 200
        assert client.get("/unmatched/private-case-123").status_code == 404
        assert client.post("/internal/facts", json={}).status_code == 401
        metrics = client.get("/metrics", headers={"Authorization": f"Bearer {MONITOR_TOKEN}"})
        assert metrics.status_code == 200
        assert metrics.headers["content-type"].startswith("text/plain")
        text = metrics.text
        assert (
            'ai_http_requests_total{method="GET",route="/health/live",status_class="2xx"} 1.0'
            in text
        )
        assert 'route="other",status_class="4xx"' in text
        assert 'route="/internal/facts",status_class="4xx"' in text
        assert "private-case-123" not in text and "secret-query" not in text
        assert MONITOR_TOKEN not in text and SERVICE_TOKEN not in text
        assert "ai_http_requests_in_progress 0.0" in text


def test_rejects_weak_or_reused_monitoring_credentials(tmp_path):
    with pytest.raises(ValidationError):
        settings(tmp_path, metrics_enabled=True, metrics_auth_token="weak")
    with pytest.raises(ValidationError):
        settings(
            tmp_path,
            metrics_enabled=True,
            metrics_auth_token=SERVICE_TOKEN,
            internal_api_enabled=True,
            ai_service_secret=SERVICE_TOKEN,
        )


def test_multiple_app_instances_have_independent_registries(tmp_path):
    config = settings(tmp_path, metrics_enabled=True, metrics_auth_token=MONITOR_TOKEN)
    with TestClient(create_app(config)) as first, TestClient(create_app(config)) as second:
        first.get("/health/live")
        one = first.get("/metrics", headers={"Authorization": f"Bearer {MONITOR_TOKEN}"}).text
        two = second.get("/metrics", headers={"Authorization": f"Bearer {MONITOR_TOKEN}"}).text
        assert 'route="/health/live"' in one
        assert 'route="/health/live"' not in two


@pytest.mark.asyncio
async def test_provider_instrumentation_counts_real_attempts_and_known_usage():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from pydantic import BaseModel

    from app.modules.llm.models import GenerationResult, Usage
    from app.observability.metrics import Metrics
    from app.observability.provider_metrics import observed_generate
    from app.providers.llm.provider_errors import ProviderError

    class Result(BaseModel):
        value: int

    metrics = Metrics()
    provider = SimpleNamespace(
        generate=AsyncMock(
            return_value=GenerationResult(
                "groq", "private-model", Result(value=1), Usage(12, 3, 15, "PROVIDER_REPORTED")
            )
        )
    )
    await observed_generate(metrics, provider, "groq", None, "secret system", "secret input")
    assert metrics.registry.get_sample_value("ai_input_tokens_total", {"provider": "groq"}) == 12
    assert metrics.registry.get_sample_value("ai_output_tokens_total", {"provider": "groq"}) == 3
    assert (
        metrics.registry.get_sample_value(
            "ai_provider_requests_total", {"provider": "groq", "result": "success"}
        )
        == 1
    )
    provider.generate.side_effect = ProviderError("PROVIDER_RATE_LIMITED", retryable=True)
    with pytest.raises(ProviderError):
        await observed_generate(metrics, provider, "groq", None, "", "")
    assert (
        metrics.registry.get_sample_value(
            "ai_provider_requests_total", {"provider": "groq", "result": "rate_limited"}
        )
        == 1
    )
    from prometheus_client import generate_latest

    text = generate_latest(metrics.registry).decode()
    assert "secret input" not in text and "private-model" not in text


@pytest.mark.asyncio
async def test_unknown_provider_and_missing_usage_do_not_create_sensitive_labels():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from prometheus_client import generate_latest
    from pydantic import BaseModel

    from app.modules.llm.models import GenerationResult
    from app.observability.metrics import Metrics
    from app.observability.provider_metrics import observed_generate

    class Result(BaseModel):
        value: int

    metrics = Metrics()
    provider = SimpleNamespace(
        generate=AsyncMock(return_value=GenerationResult("secret", "secret", Result(value=1)))
    )
    await observed_generate(metrics, provider, "private-provider", None, "", "")
    text = generate_latest(metrics.registry).decode()
    assert 'provider="other"' in text
    assert "private-provider" not in text
    assert metrics.registry.get_sample_value("ai_input_tokens_total", {"provider": "other"}) is None


def test_monitoring_examples_are_parseable_and_reference_real_metrics():
    import json
    from pathlib import Path

    import yaml

    root = Path(__file__).resolve().parents[1]
    config = yaml.safe_load(
        (root / "monitoring/prometheus/prometheus.example.yml").read_text(encoding="utf-8")
    )
    rule = yaml.safe_load(
        (root / "monitoring/prometheus/alert_rules.yml").read_text(encoding="utf-8")
    )
    assert (
        config["scrape_configs"][0]["authorization"]["credentials_file"]
        == "/run/secrets/ai_metrics_token"
    )
    assert config["scrape_configs"][0]["scheme"] == "https"
    assert rule["groups"][0]["rules"]
    dashboard = json.loads(
        (root / "monitoring/grafana/dashboards/ai_service_overview.json").read_text(
            encoding="utf-8"
        )
    )
    queries = [target["expr"] for panel in dashboard["panels"] for target in panel["targets"]]
    assert len(queries) == 4
    assert any("ai_http_requests_total" in item for item in queries)
    assert any("ai_provider_requests_total" in item for item in queries)
    assert all("case_id" not in item and "user_id" not in item for item in queries)


@pytest.mark.asyncio
async def test_orchestrator_metrics_record_authorized_fallback_and_reported_tokens():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from app.modules.llm.models import GenerationResult, Usage
    from app.modules.llm.orchestrator import LLMOrchestrator
    from app.observability.metrics import Metrics
    from app.providers.llm.provider_errors import ProviderError
    from app.providers.llm.provider_registry import ProviderRegistry
    from tests.test_llm_providers import Output, request

    config = Settings(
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
        generate=AsyncMock(
            return_value=GenerationResult(
                "ollama", "test-model", Output(sites=2), Usage(7, 4, 11, "PROVIDER_REPORTED")
            )
        )
    )
    registry.providers = {"groq": primary, "ollama": fallback}
    metrics = Metrics()
    result = await LLMOrchestrator(config, registry, metrics).generate(request(local=True))
    assert result.provider == "ollama"
    assert (
        metrics.registry.get_sample_value(
            "ai_provider_requests_total", {"provider": "groq", "result": "error"}
        )
        == 1
    )
    assert (
        metrics.registry.get_sample_value(
            "ai_provider_requests_total", {"provider": "ollama", "result": "success"}
        )
        == 1
    )
    assert (
        metrics.registry.get_sample_value("ai_provider_fallback_total", {"provider": "ollama"}) == 1
    )
    assert metrics.registry.get_sample_value("ai_input_tokens_total", {"provider": "ollama"}) == 7


def test_metrics_rejects_duplicate_authorization_headers(tmp_path):
    config = settings(tmp_path, metrics_enabled=True, metrics_auth_token=MONITOR_TOKEN)
    with TestClient(create_app(config)) as client:
        response = client.get(
            "/metrics",
            headers=[
                ("authorization", f"Bearer {MONITOR_TOKEN}"),
                ("authorization", f"Bearer {MONITOR_TOKEN}"),
            ],
        )
        assert response.status_code == 401
