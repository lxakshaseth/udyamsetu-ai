from pathlib import Path

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.exceptions import AppError
from app.factory import create_app
from app.utils.text_utils import normalize_whitespace, validate_text


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(_env_file=None, app_env="test", temp_directory=tmp_path, max_request_size_mb=1)


@pytest.fixture
def app(settings: Settings):
    app = create_app(settings)

    class Payload(BaseModel):
        number: int

    @app.post("/fixture")
    async def fixture(payload: Payload) -> dict[str, int]:
        return {"number": payload.number}

    @app.post("/body")
    async def body(request: Request) -> dict[str, int]:
        return {"length": len(await request.body())}

    @app.get("/failure")
    async def failure() -> None:
        raise RuntimeError("SECRET_UNEXPECTED_VALUE")

    @app.get("/expected")
    async def expected() -> None:
        raise AppError(409, "CONFLICT", "Safe error")

    return app


def test_health_and_lifespan(app, tmp_path: Path) -> None:
    with TestClient(app) as client:
        health = client.get("/health").json()
        assert health["service"] == "UdyamSetu AI Service"
        assert health["uptimeSeconds"] >= 0
        assert health["timestamp"].endswith("Z")
        assert client.get("/health/live").json() == {"status": "alive"}
        ready = client.get("/health/ready")
        assert ready.status_code == 200 and not any(ready.json()["capabilities"].values())
        http = app.state.http_client
        assert not http.is_closed and Path(app.state.temp_directory).exists()
    assert http.is_closed and not list(tmp_path.iterdir())
    assert app.state.ready is False


def test_not_ready_without_lifespan(app) -> None:
    with TestClient(app, raise_server_exceptions=False) as client:
        app.state.ready = False
        assert client.get("/health/ready").status_code == 503


def test_ids_and_security_headers(app) -> None:
    with TestClient(app) as client:
        response = client.get(
            "/health", headers={"X-Request-ID": "known-id", "X-Correlation-ID": "correlation-1"}
        )
        assert response.headers["x-request-id"] == "known-id"
        assert response.headers["x-correlation-id"] == "correlation-1"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["cache-control"] == "no-store"
        replaced = client.get("/health", headers={"X-Request-ID": "bad id"})
        assert replaced.headers["x-request-id"] != "bad id"
        assert (
            client.get("/health").headers["x-request-id"]
            != client.get("/health").headers["x-request-id"]
        )


def test_errors_are_sanitized_and_correlated(app) -> None:
    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/failure", headers={"X-Request-ID": "error-id"})
        assert response.status_code == 500 and response.json()["requestId"] == "error-id"
        assert "SECRET_UNEXPECTED_VALUE" not in response.text and "Traceback" not in response.text
        assert client.get("/expected").json()["error"]["code"] == "CONFLICT"
        assert client.get("/nope").status_code == 404
        assert client.post("/health").status_code == 405
        invalid = client.post("/fixture", json={"number": "PRIVATE_VALUE"})
        assert invalid.status_code == 422 and "PRIVATE_VALUE" not in invalid.text


def test_body_limits_with_and_without_content_length(app) -> None:
    with TestClient(app, raise_server_exceptions=False) as client:
        assert client.post("/body", content=b"x" * (1024 * 1024 + 1)).status_code == 413
        assert client.post("/body", content=b"ok").json()["length"] == 2

        def chunks():
            yield b"x" * 600_000
            yield b"x" * 600_000

        response = client.post("/body", content=chunks())
        assert response.status_code == 413
        assert response.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_documentation_and_no_fake_routes(app) -> None:
    with TestClient(app) as client:
        assert client.get("/docs").status_code == 200
        assert client.get("/redoc").status_code == 200
        paths = client.get("/openapi.json").json()["paths"]
        assert set(paths) == {
            "/health",
            "/health/live",
            "/health/ready",
            "/fixture",
            "/body",
            "/failure",
            "/expected",
        }
        assert client.post("/v1/facts/extract").status_code == 404
    prod = create_app(Settings(_env_file=None, app_env="production"))
    with TestClient(prod) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/openapi.json").status_code == 404


@pytest.mark.parametrize(
    "kwargs",
    [
        {"app_env": "wrong"},
        {"port": 0},
        {"max_request_size_mb": 0},
        {"request_timeout_seconds": 0},
        {"supported_languages": ["fr"]},
        {"default_language": "hi", "supported_languages": ["en"]},
        {"app_env": "production", "debug": True},
        {"backend_url": "http://user:password@example.org"},
        {"backend_url": "http://localhost:bad"},
        {"backend_url": "https://example.org/private"},
    ],
)
def test_invalid_configuration(kwargs) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **kwargs)


def test_secret_and_environment(monkeypatch) -> None:
    monkeypatch.setenv("PORT", "8123")
    settings = Settings(_env_file=None, ai_service_secret="private-value")
    assert settings.port == 8123 and "private-value" not in repr(settings)
    assert not settings.llm_enabled


@pytest.mark.parametrize(
    "text", ["नमस्ते दो दुकानें", "मराठी मजकूर", "Sample Works", "Meri shop 2 hai", "₹ 1,20,000"]
)
def test_unicode_and_text_preservation(text: str) -> None:
    assert validate_text(text, 100) == text
    assert normalize_whitespace("  " + text + "  ") == text


def test_invalid_text() -> None:
    with pytest.raises(ValueError):
        validate_text("  ", 100)
    with pytest.raises(ValueError):
        validate_text("long", 3)


@pytest.mark.asyncio
async def test_concurrent_request_ids_are_isolated(settings: Settings) -> None:
    import asyncio

    import httpx
    from asgi_lifespan import LifespanManager

    app = create_app(settings)
    async with (
        LifespanManager(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        responses = await asyncio.gather(
            *(client.get("/health", headers={"X-Request-ID": f"request-{i}"}) for i in range(20))
        )
    assert [r.headers["x-request-id"] for r in responses] == [f"request-{i}" for i in range(20)]


def test_logs_do_not_expose_headers_or_query(app, capsys) -> None:
    with TestClient(app) as client:
        client.get(
            "/health?token=secret-query",
            headers={"Authorization": "Bearer secret-token", "Cookie": "session=secret-cookie"},
        )
    output = capsys.readouterr().out
    assert "secret-query" not in output
    assert "secret-token" not in output
    assert "secret-cookie" not in output


def test_enabled_flag_does_not_claim_capability(tmp_path: Path) -> None:
    app = create_app(
        Settings(
            _env_file=None,
            app_env="test",
            temp_directory=tmp_path,
            llm_enabled=True,
            primary_llm_provider="ollama",
            ollama_enabled=True,
            ollama_model="test-model",
            allowed_llm_providers=["ollama"],
        )
    )
    with TestClient(app) as client:
        assert client.get("/health/ready").json()["capabilities"]["factExtraction"] is False
        assert app.state.capabilities.states()["factExtraction"] == "NOT_IMPLEMENTED"


@pytest.mark.asyncio
async def test_chunked_stream_exceeds_limit(settings: Settings) -> None:
    import httpx
    from asgi_lifespan import LifespanManager

    app = create_app(settings)

    @app.post("/consume")
    async def consume(request: Request) -> dict[str, int]:
        return {"length": len(await request.body())}

    async def chunks():
        yield b"x" * 600_000
        yield b"x" * 600_000

    async with (
        LifespanManager(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client,
    ):
        response = await client.post("/consume", content=chunks())
        assert response.status_code == 413
        assert response.json()["requestId"] == response.headers["x-request-id"]


@pytest.mark.asyncio
async def test_concurrent_log_context_isolation(settings: Settings, monkeypatch) -> None:
    import asyncio

    import httpx
    import structlog
    from asgi_lifespan import LifespanManager

    captured: list[dict[str, object]] = []

    class Logger:
        def info(self, _event: str, **fields: object) -> None:
            captured.append({**fields, **structlog.contextvars.get_contextvars()})

    app = create_app(settings)
    async with LifespanManager(app):
        monkeypatch.setattr("app.middleware.request_id.structlog.get_logger", lambda: Logger())
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            await asyncio.gather(
                *(
                    client.get(
                        "/health",
                        headers={"X-Request-ID": f"request-{i}", "X-Correlation-ID": f"corr-{i}"},
                    )
                    for i in range(20)
                )
            )
    pairs = {(str(item["requestId"]), str(item["correlationId"])) for item in captured}
    assert pairs == {(f"request-{i}", f"corr-{i}") for i in range(20)}
