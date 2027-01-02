from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.factory import create_app
from app.schemas.contracts import FactsRequest
from app.services.facts.fact_extractor import extract_facts
from tests.contracts.test_internal_contracts import FACTS, SECRET


def build_request(text, **changes):
    payload = deepcopy(FACTS)
    payload["transcript"] = text
    payload.update(changes)
    return FactsRequest.model_validate(payload)


@pytest.mark.parametrize(
    ("text", "value"),
    [("There are 3 employees", 3), ("we have 0 employees.", 0), ("मेरे पास १२ कर्मचारी हैं", 12)],
)
def test_exact_employee_statements(text, value):
    result = extract_facts(build_request(text))
    assert len(result.candidates) == 1
    assert result.candidates[0].value == value
    assert result.candidates[0].source_quote in text


@pytest.mark.parametrize(
    "text",
    [
        "not 3 employees",
        "3 employees, sorry 5 employees",
        "I do not know how many employees",
        "Are there 3 employees?",
        "3 employees in another company",
        "there are 9007199254740992 employees",
        "three employees",
        "3 employees and 2 sites",
    ],
)
def test_ambiguous_or_unsupported_statements_abstain(text):
    assert extract_facts(build_request(text)).candidates == []


def test_confirmed_fact_is_not_overridden():
    request = build_request(
        "3 employees",
        context={"confirmedFacts": {"employee_count": 7}, "pendingClarifications": []},
    )
    assert extract_facts(request).candidates == []


def test_unauthorized_field_is_not_returned():
    request = build_request("3 employees", allowedFields=["active_sites"])
    assert extract_facts(request).candidates == []


@pytest.mark.parametrize("route", ["/v1/facts/extract", "/internal/facts"])
def test_authenticated_endpoint_is_opt_in_and_compatible(route, tmp_path):
    settings = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        fact_extraction_enabled=True,
    )
    with TestClient(create_app(settings)) as client:
        assert client.post(route, json=FACTS).status_code == 401
        response = client.post(route, json=FACTS, headers={"Authorization": f"Bearer {SECRET}"})
        assert response.status_code == 200
        result = response.json()
        assert result["candidates"] == [
            {
                "field": "employee_count",
                "value": 3,
                "valueType": "INTEGER",
                "unit": "employees",
                "sourceQuote": "There are 3 employees",
            }
        ]
        assert (
            result["clarifications"] == result["ambiguities"] == result["proposedCorrections"] == []
        )
        assert client.get("/health/ready").json()["capabilities"]["factExtraction"] is False


@pytest.mark.parametrize(
    ("text", "field", "value"),
    [
        ("2 active sites", "active_sites", 2),
        ("Business name: Sample Store", "business_name", "Sample Store"),
        ("We have a designated contact.", "designated_contact", True),
        ("We do not have a designated contact.", "designated_contact", False),
    ],
)
def test_other_explicit_supported_facts(text, field, value):
    result = extract_facts(build_request(text, allowedFields=[field]))
    assert len(result.candidates) == 1 and result.candidates[0].value == value


def test_ambiguous_worker_or_location_not_interpreted():
    assert not extract_facts(build_request("5 workers")).candidates
    assert not extract_facts(
        build_request("5 locations", allowedFields=["active_sites"])
    ).candidates


def test_business_name_correction_abstains():
    request = build_request(
        "Business name: Old Name, sorry New Name", allowedFields=["business_name"]
    )
    assert extract_facts(request).candidates == []
