import asyncio
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.deadlines import Deadline
from app.core.exceptions import AppError
from app.factory import create_app
from app.schemas.contracts import (
    CandidateFact,
    DocumentRequest,
    DocumentResponse,
    FactsRequest,
    FactsResponse,
    RankingRequest,
    RankingResponse,
)
from app.services.concurrency_service import ConcurrencyService
from app.services.request_validation import validate_reference
from app.services.response_validation import (
    validate_document_response,
    validate_facts_response,
    validate_ranking_response,
)

SECRET = "x" * 32
PREVIOUS = "y" * 32
REQUEST = "00000000-0000-4000-8000-000000000001"
CASE = "00000000-0000-4000-8000-000000000002"
TURN = "00000000-0000-4000-8000-000000000003"
COMMON = {
    "requestId": REQUEST,
    "schemaVersion": "1.0",
    "caseId": CASE,
    "inputRevision": 1,
    "processingVersion": 1,
}
FACTS = {
    **COMMON,
    "turnId": TURN,
    "transcript": "There are 3 employees",
    "language": "en",
    "allowedFields": ["employee_count"],
    "context": {"confirmedFacts": {}, "pendingClarifications": []},
}
DOC = {
    **COMMON,
    "documentId": TURN,
    "documentReference": f"ref:{TURN}",
    "mimeType": "application/pdf",
    "documentType": "TRAINING",
    "languageHints": ["en"],
    "allowedFields": ["business_name"],
}
ASR = {**COMMON, "turnId": TURN, "audioReference": f"ref:{TURN}", "languageHints": ["en"]}
RANK = {
    **COMMON,
    "question": "Why?",
    "language": "en",
    "passages": [{"passageId": TURN, "sourceVersion": "1", "excerpt": "fictional source"}],
}
EXPLAIN = {
    **COMMON,
    "evaluationId": TURN,
    "outputLanguage": "hi",
    "decision": {
        "route": None,
        "ready": False,
        "readiness": "BLOCKED",
        "missing": [],
        "retained": [],
    },
    "allowedFacts": {},
    "allowedPassages": [],
    "allowedNextActions": [],
}
TTS = {
    **COMMON,
    "evaluationId": TURN,
    "language": "hi",
    "text": "नमस्ते",
    "voicePreference": "default",
}
ROUTES = [
    ("/internal/asr", ASR),
    ("/internal/facts", FACTS),
    ("/v1/facts/extract", FACTS),
    ("/internal/document", DOC),
    ("/internal/rank", RANK),
    ("/internal/explain", EXPLAIN),
    ("/internal/tts", TTS),
]


@pytest.fixture
def settings(tmp_path):
    return Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        ai_service_previous_secret=PREVIOUS,
    )


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings), raise_server_exceptions=False) as value:
        yield value


@pytest.mark.parametrize("path,payload", ROUTES)
def test_all_internal_routes_authenticate_before_body_validation(client, path, payload):
    response = client.post(
        path, content=b"not valid json", headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["error"]["code"] == "AUTHENTICATION_REQUIRED"
    assert "not valid json" not in response.text
    for token in ("Bearer invalid", "Basic abc", "Bearer ", "Bearer abc def"):
        assert client.post(path, json=payload, headers={"Authorization": token}).status_code == 401
    assert client.post(path + "?token=" + SECRET, json=payload).status_code == 401


@pytest.mark.parametrize("path,payload", ROUTES)
def test_valid_requests_return_nonretryable_disabled(client, path, payload):
    response = client.post(
        path,
        json=payload,
        headers={
            "Authorization": "Bearer " + SECRET,
            "X-Request-ID": REQUEST,
            "X-Correlation-ID": CASE,
        },
    )
    assert response.status_code == 503, response.text
    assert response.json()["error"] == {
        "code": "CAPABILITY_DISABLED",
        "message": "AI processing is not available.",
        "retryable": False,
    }
    assert response.json()["requestId"] == REQUEST
    assert response.headers["x-correlation-id"] == CASE
    assert response.json()["correlationId"] == CASE
    assert SECRET not in response.text


def test_rotation_and_disabled_router(client, tmp_path):
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={"Authorization": "Bearer " + PREVIOUS}
        ).status_code
        == 503
    )
    app = create_app(Settings(_env_file=None, temp_directory=tmp_path))
    with TestClient(app) as disabled:
        assert disabled.post("/internal/facts", json=FACTS).status_code == 404
        assert disabled.get("/health/ready").status_code == 200


def test_settings_require_credentials(tmp_path):
    for value in ("", "short", " " * 32):
        with pytest.raises(ValidationError):
            Settings(
                _env_file=None,
                internal_api_enabled=True,
                ai_service_secret=value,
                temp_directory=tmp_path,
            )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            internal_api_enabled=True,
            ai_service_secret="x" * 32,
            app_env="production",
        )


def test_metadata_and_deadline(client):
    auth = {"Authorization": "Bearer " + SECRET}
    assert (
        client.post(
            "/internal/facts", json={**FACTS, "inputRevision": -1}, headers=auth
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/internal/facts", json={**FACTS, "processingVersion": "1"}, headers=auth
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/internal/facts", json={**FACTS, "schemaVersion": "2"}, headers=auth
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Input-Revision": "9"}
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Request-ID": TURN}
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Correlation-ID": "not-a-uuid"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Deadline-At": "2020-01-01T00:00:00Z"}
        ).status_code
        == 504
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Deadline-At": "invalid"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/internal/facts", json=FACTS, headers={**auth, "X-Deadline-At": "2030-01-01T00:00:00"}
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/internal/facts",
            json=FACTS,
            headers={
                **auth,
                "X-Deadline-At": (datetime.now(UTC) + timedelta(seconds=20)).isoformat(),
            },
        ).status_code
        == 503
    )


def test_provider_policy_and_private_input_redaction(client):
    auth = {"Authorization": "Bearer " + SECRET}
    body = {
        **FACTS,
        "providerPolicy": {
            "primaryProvider": "openai",
            "allowedProviders": ["openai"],
            "operation": "FACT_EXTRACTION",
        },
    }
    assert client.post("/internal/facts", json=body, headers=auth).status_code == 403
    body["providerPolicy"] = {
        "primaryProvider": "groq",
        "allowedProviders": ["groq"],
        "operation": "FACT_EXTRACTION",
    }
    assert client.post("/internal/facts", json=body, headers=auth).status_code == 503
    bad = {**FACTS, "transcript": "private transcript", "ownerId": "private owner"}
    result = client.post("/internal/facts", json=bad, headers=auth)
    assert result.status_code == 422 and "private" not in result.text


def test_file_references(settings):
    validate_reference(f"ref:{TURN}", settings)
    for value in (
        "file:///etc/passwd",
        "http://localhost/secret",
        "https://evil.example/token?token=secret",
        "ref:not-uuid",
    ):
        with pytest.raises(AppError):
            validate_reference(value, settings)
    trusted = Settings(_env_file=None, trusted_file_hosts=["files.example"])
    validate_reference(
        "https://files.example/storage/v1/object/sign/udyamsetu-evidence/case/file?token=abc",
        trusted,
    )
    with pytest.raises(AppError):
        validate_reference(
            "https://files.example/storage/v1/object/sign/udyamsetu-evidence/case/%252e%252e/file",
            trusted,
        )


def test_facts_response_validation():
    req = FactsRequest.model_validate(FACTS)
    body = {
        **COMMON,
        "turnId": TURN,
        "candidates": [
            {
                "field": "employee_count",
                "value": 3,
                "valueType": "INTEGER",
                "unit": "employees",
                "sourceQuote": "3 employees",
                "confidence": 0.9,
            }
        ],
        "ambiguities": [],
        "proposedCorrections": [],
        "clarifications": [],
    }
    validate_facts_response(req, FactsResponse.model_validate(body))
    for candidate in (
        {**body["candidates"][0], "sourceQuote": "not in transcript"},
        {**body["candidates"][0], "sourceQuote": None},
        {**body["candidates"][0], "unit": "sites"},
        {**body["candidates"][0], "value": True},
    ):
        with pytest.raises(ValueError):
            validate_facts_response(
                req, FactsResponse.model_validate({**body, "candidates": [candidate]})
            )
    with pytest.raises(ValueError):
        validate_facts_response(
            req, FactsResponse.model_validate({**body, "candidates": body["candidates"] * 2})
        )
    confirmed = FactsRequest.model_validate(
        {**FACTS, "context": {"confirmedFacts": {"employee_count": 7}}}
    )
    with pytest.raises(ValueError):
        validate_facts_response(confirmed, FactsResponse.model_validate(body))
    with pytest.raises(ValidationError):
        CandidateFact.model_validate({**body["candidates"][0], "readinessOverride": True})


def test_document_and_ranking_response_validation():
    req = DocumentRequest.model_validate(DOC)
    document = {
        **COMMON,
        "documentId": TURN,
        "extractionMethod": "OCR",
        "pageCount": 1,
        "pages": [{"pageNumber": 1, "text": "Sample", "method": "OCR"}],
        "candidates": [
            {"field": "business_name", "value": "Sample", "sourcePage": 1, "sourceQuote": "Sample"}
        ],
        "unreadableFields": [],
        "warnings": [],
    }
    validate_document_response(req, DocumentResponse.model_validate(document))
    with pytest.raises(ValueError):
        validate_document_response(
            req,
            DocumentResponse.model_validate(
                {**document, "pages": [document["pages"][0], document["pages"][0]]}
            ),
        )
    ranking = RankingRequest.model_validate(RANK)
    with pytest.raises(ValueError):
        validate_ranking_response(
            ranking,
            RankingResponse.model_validate(
                {**COMMON, "rankedPassages": [{"passageId": str(uuid4()), "score": 0.9}]}
            ),
        )


@pytest.mark.asyncio
async def test_concurrency_releases_after_timeout_and_cancellation(settings):
    limits = ConcurrencyService(settings)
    deadline = Deadline(None, 1, 120)
    async with limits.acquire("asr", deadline):
        async with limits.acquire("asr", deadline):
            with pytest.raises(AppError) as error:
                async with limits.acquire("asr", deadline):
                    pass
            assert error.value.status == 429

    async def wait_forever():
        async with limits.acquire("asr", Deadline(None, 1, 120)):
            await asyncio.Event().wait()

    task = asyncio.create_task(wait_forever())
    await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    async with limits.acquire("asr", Deadline(None, 1, 120)):
        pass


def test_header_body_identity_and_limits(client):
    auth = {"Authorization": "Bearer " + SECRET}
    payload = {**FACTS, "correlationId": CASE}
    result = client.post("/internal/facts", json=payload, headers=auth)
    assert result.status_code == 503
    assert result.headers["x-request-id"] == REQUEST
    assert result.headers["x-correlation-id"] == CASE
    assert (
        client.post(
            "/internal/facts", json=payload, headers={**auth, "X-Correlation-ID": TURN}
        ).status_code
        == 409
    )
    assert (
        client.post(
            "/internal/facts",
            json={
                **FACTS,
                "context": {
                    "confirmedFacts": {"employee_count": "abc"},
                    "pendingClarifications": [],
                },
            },
            headers=auth,
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/internal/facts",
            json={**FACTS, "allowedUnits": {"employee_count": ["sites"]}},
            headers=auth,
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/internal/facts",
            json={**FACTS, "allowedUnits": {"employee_count": ["employees"]}},
            headers=auth,
        ).status_code
        == 503
    )
    assert client.post("/v1/facts/extract/", json=FACTS).status_code == 401


@pytest.mark.asyncio
async def test_capacity_waiter_cancellation_releases_global_permit(settings):
    limits = ConcurrencyService(settings)
    async with limits.acquire("asr", Deadline(None, 2, 120)):
        async with limits.acquire("asr", Deadline(None, 2, 120)):

            async def waiter():
                async with limits.acquire("asr", Deadline(None, 2, 120)):
                    pass

            task = asyncio.create_task(waiter())
            await asyncio.sleep(0)
            task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await task
    async with limits.acquire("asr", Deadline(None, 2, 120)):
        pass


def test_authenticated_requests_require_json(client):
    auth = {"Authorization": "Bearer " + SECRET, "Content-Type": "text/plain"}
    result = client.post("/internal/facts", content="private payload", headers=auth)
    assert result.status_code == 415
    assert result.json()["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"
    assert "private payload" not in result.text


def test_disabled_previous_secret_and_restricted_languages(tmp_path):
    config = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        supported_languages=["en"],
    )
    with TestClient(create_app(config)) as client:
        assert (
            client.post(
                "/internal/facts", json=FACTS, headers={"Authorization": "Bearer " + PREVIOUS}
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/internal/tts", json=TTS, headers={"Authorization": "Bearer " + SECRET}
            ).status_code
            == 422
        )


def test_openapi_exposes_service_security_and_disabled_responses(client):
    schema = client.get("/openapi.json").json()
    assert schema["components"]["securitySchemes"]["ServiceBearer"]["scheme"] == "bearer"
    for path, _ in ROUTES:
        operation = schema["paths"][path]["post"]
        assert {"ServiceBearer": []} in operation["security"]
        assert "503" in operation["responses"]


@pytest.mark.parametrize(
    "host",
    [
        "127.0.0.1",
        "localhost",
        "metadata.google.internal",
        "https://files.example",
        "*.example.org",
    ],
)
def test_unsafe_trusted_file_hosts_rejected(host):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, trusted_file_hosts=[host])


def test_asr_and_tts_response_validation():
    from app.schemas.contracts import AsrRequest, AsrResponse, TtsRequest, TtsResponseMetadata
    from app.services.response_validation import validate_asr_response, validate_tts_response

    req = AsrRequest.model_validate(ASR)
    response = AsrResponse.model_validate(
        {
            **COMMON,
            "turnId": TURN,
            "transcript": "hello",
            "language": "en",
            "segments": [{"startMs": 0, "endMs": 5, "text": "hello"}],
        }
    )
    validate_asr_response(req, response, 100)
    with pytest.raises(ValueError):
        validate_asr_response(req, response, 2)
    with pytest.raises(ValidationError):
        AsrResponse.model_validate(
            {
                **COMMON,
                "turnId": TURN,
                "transcript": "hello",
                "language": "en",
                "segments": [{"startMs": 5, "endMs": 1, "text": "hello"}],
            }
        )
    request = TtsRequest.model_validate(TTS)
    output = TtsResponseMetadata.model_validate(
        {**COMMON, "evaluationId": TURN, "contentType": "audio/wav", "byteLength": 3}
    )
    validate_tts_response(request, output, b"abc", 4)
    with pytest.raises(ValueError):
        validate_tts_response(request, output, b"xx", 4)


def test_explanation_response_rejects_unapproved_citation_and_action():
    from app.schemas.contracts import ExplanationRequest, ExplanationResponse
    from app.services.response_validation import validate_explanation_response

    body = {
        **EXPLAIN,
        "allowedPassages": [{"passageId": TURN, "ruleCode": "S1", "excerpt": "fictional"}],
        "allowedNextActions": ["REVIEW"],
    }
    request = ExplanationRequest.model_validate(body)
    response = {
        **COMMON,
        "evaluationId": TURN,
        "language": "hi",
        "summary": "उदाहरण",
        "claims": [{"claimId": "c1", "referenceIds": [TURN]}],
        "nextAction": "REVIEW",
    }
    validate_explanation_response(request, ExplanationResponse.model_validate(response))
    with pytest.raises(ValueError):
        validate_explanation_response(
            request, ExplanationResponse.model_validate({**response, "nextAction": "APPROVE"})
        )
    with pytest.raises(ValueError):
        validate_explanation_response(
            request,
            ExplanationResponse.model_validate(
                {**response, "claims": [{"claimId": "c1", "referenceIds": [str(uuid4())]}]}
            ),
        )


@pytest.mark.asyncio
async def test_deadline_timeout_cancels_future_work():
    deadline = Deadline(None, 0.01, 120)
    with pytest.raises(TimeoutError):
        async with deadline.timeout_context():
            await asyncio.sleep(1)
    assert deadline.is_expired()
    with pytest.raises(AppError) as error:
        deadline.ensure_not_expired()
    assert error.value.status == 504
