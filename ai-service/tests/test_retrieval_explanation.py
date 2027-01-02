from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.factory import create_app
from tests.contracts.test_internal_contracts import EXPLAIN, RANK, SECRET


@pytest.fixture
def client(tmp_path):
    settings = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        ranking_enabled=True,
        lexical_ranking_enabled=True,
        explanation_enabled=True,
        extractive_explanation_enabled=True,
    )
    with TestClient(create_app(settings)) as value:
        yield value


def test_lexical_ranking_only_returns_matching_authorized_passages(client):
    payload = deepcopy(RANK)
    payload["question"] = "loan subsidy"
    payload["passages"] = [
        {
            "passageId": "00000000-0000-4000-8000-000000000004",
            "sourceVersion": "1",
            "excerpt": "Loan subsidy maximum",
        },
        {
            "passageId": "00000000-0000-4000-8000-000000000005",
            "sourceVersion": "1",
            "excerpt": "loan only",
        },
        {
            "passageId": "00000000-0000-4000-8000-000000000006",
            "sourceVersion": "1",
            "excerpt": "unrelated",
        },
    ]
    assert client.post("/internal/rank", json=payload).status_code == 401
    response = client.post(
        "/internal/rank", json=payload, headers={"Authorization": f"Bearer {SECRET}"}
    )
    assert response.status_code == 200, response.text
    assert response.json()["rankedPassages"] == [
        {"passageId": payload["passages"][0]["passageId"], "score": 1.0},
        {"passageId": payload["passages"][1]["passageId"], "score": 0.5},
    ]


def test_devanagari_tokens_and_empty_match(client):
    payload = deepcopy(RANK)
    payload.update(question="कर्ज योजना", language="mr")
    payload["passages"][0]["excerpt"] = "कर्ज योजना उपलब्ध"
    headers = {"Authorization": f"Bearer {SECRET}"}
    assert (
        client.post("/internal/rank", json=payload, headers=headers).json()["rankedPassages"][0][
            "score"
        ]
        == 1.0
    )
    payload["question"] = "unrelated"
    assert (
        client.post("/internal/rank", json=payload, headers=headers).json()["rankedPassages"] == []
    )


def test_explanation_quotes_exact_source_and_preserves_backend_status(client):
    payload = deepcopy(EXPLAIN)
    payload["outputLanguage"] = "en"
    payload["allowedPassages"] = [
        {
            "passageId": "00000000-0000-4000-8000-000000000004",
            "ruleCode": "SOURCE",
            "excerpt": "Maximum assistance is ₹5 lakh, subject to conditions.",
        }
    ]
    response = client.post(
        "/internal/explain", json=payload, headers={"Authorization": f"Bearer {SECRET}"}
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert "BLOCKED" in result["summary"]
    assert payload["allowedPassages"][0]["excerpt"] in result["summary"]
    assert "guaranteed" not in result["summary"].lower()
    assert result["claims"][0]["referenceIds"] == [payload["allowedPassages"][0]["passageId"]]
    assert result["nextAction"] is None


def test_explanation_abstains_without_source(client):
    response = client.post(
        "/internal/explain", json=EXPLAIN, headers={"Authorization": f"Bearer {SECRET}"}
    )
    assert response.status_code == 200
    assert response.json()["claims"] == []


def test_duplicate_source_ids_are_rejected(client):
    payload = deepcopy(EXPLAIN)
    passage = {
        "passageId": "00000000-0000-4000-8000-000000000004",
        "ruleCode": "SOURCE",
        "excerpt": "Authorized excerpt",
    }
    payload["allowedPassages"] = [passage, passage]
    response = client.post(
        "/internal/explain", json=payload, headers={"Authorization": f"Bearer {SECRET}"}
    )
    assert response.status_code == 422


def test_extractive_verifier_rejects_unsupported_semantic_changes():
    from app.schemas.contracts import ExplanationRequest
    from app.services.extractive_explanation import explain_extractive, verify_extractive

    payload = deepcopy(EXPLAIN)
    payload["outputLanguage"] = "en"
    payload["allowedPassages"] = [
        {
            "passageId": "00000000-0000-4000-8000-000000000004",
            "ruleCode": "SOURCE",
            "excerpt": "A loan of up to ₹5 lakh may be available, subject to conditions.",
        }
    ]
    request = ExplanationRequest.model_validate(payload)
    response = explain_extractive(request)
    for change in (
        "A grant of ₹5 lakh is guaranteed.",
        "A loan of ₹5 lakh is guaranteed.",
        "A loan of up to ₹5 lakh is available before 31 December.",
        "You are eligible.",
    ):
        with pytest.raises(ValueError):
            verify_extractive(request, response.model_copy(update={"summary": change}))
    with pytest.raises(ValueError):
        verify_extractive(request, response.model_copy(update={"claims": []}))
