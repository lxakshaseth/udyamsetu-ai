from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.factory import create_app
from app.schemas.conversation import ConversationRequest
from app.services.conversation.dialogue_policy import decide
from tests.contracts.test_internal_contracts import CASE, COMMON, SECRET, TURN

PAYLOAD = {
    **COMMON,
    "turnId": TURN,
    "language": "en",
    "signal": "NONE",
    "allowedActions": ["ASK_QUESTION", "REQUEST_CONFIRMATION", "HUMAN_ASSISTANCE", "PAUSE"],
    "confirmedFields": [],
    "pendingCandidateFields": [],
    "pendingConfirmations": [],
    "unresolvedConflict": False,
    "questions": [
        {"questionId": "q-optional", "field": "business_name", "priority": 0, "required": False},
        {"questionId": "q-required", "field": "employee_count", "priority": 4, "required": True},
    ],
}


def decision(**updates):
    return decide(ConversationRequest.model_validate({**deepcopy(PAYLOAD), **updates}))


def test_required_question_before_optional_and_skip_answered():
    assert decision().question_id == "q-required"
    assert decision(confirmedFields=["employee_count"]).question_id == "q-optional"
    assert (
        decision(pendingCandidateFields=["employee_count"]).reason
        == "CONFIRMATION_REFERENCE_REQUIRED"
    )


def test_repetition_and_dependencies_block_questions():
    question = {
        "questionId": "q-a",
        "field": "employee_count",
        "priority": 1,
        "required": True,
        "previousAttempts": 2,
        "dependencies": ["business_name"],
    }
    assert decision(questions=[question]).action == "NO_ACTION"
    question["previousAttempts"] = 0
    assert decision(questions=[question]).action == "NO_ACTION"
    assert (
        decision(questions=[question], confirmedFields=["business_name"]).action == "ASK_QUESTION"
    )


def test_signal_is_prioritized_and_requires_backend_authorization():
    assert decision(signal="HUMAN_ASSISTANCE").action == "HUMAN_ASSISTANCE"
    result = decision(signal="HUMAN_ASSISTANCE", allowedActions=["ASK_QUESTION"])
    assert result.action == "NO_ACTION" and result.reason == "ACTION_NOT_AUTHORIZED"


def test_confirmation_does_not_confirm_and_conflict_blocks_progress():
    pending = {
        "confirmationId": str(uuid4()),
        "caseId": CASE,
        "inputRevision": 1,
        "field": "employee_count",
    }
    result = decision(pendingConfirmations=[pending])
    assert (
        result.action == "REQUEST_CONFIRMATION"
        and str(result.confirmation_id) == pending["confirmationId"]
    )
    assert (
        decision(pendingConfirmations=[pending], unresolvedConflict=True).reason
        == "UNRESOLVED_CONFLICT"
    )
    assert (
        decision(pendingConfirmations=[pending], allowedActions=["ASK_QUESTION"]).action
        == "NO_ACTION"
    )
    other = {**pending, "confirmationId": str(uuid4())}
    assert decision(pendingConfirmations=[pending, other]).reason == "MULTIPLE_CONFIRMATIONS"


def test_stale_or_cross_case_confirmation_rejected():
    pending = {
        "confirmationId": str(uuid4()),
        "caseId": str(uuid4()),
        "inputRevision": 1,
        "field": "employee_count",
    }
    with pytest.raises(ValidationError):
        decision(pendingConfirmations=[pending])
    with pytest.raises(ValidationError):
        decision(pendingConfirmations=[{**pending, "caseId": CASE, "inputRevision": 0}])


@pytest.mark.parametrize("enabled", [False, True])
def test_endpoint_authentication_and_opt_in(enabled, tmp_path):
    settings = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        conversation_ai_enabled=enabled,
    )
    with TestClient(create_app(settings)) as client:
        assert client.post("/internal/conversation", json=PAYLOAD).status_code == 401
        response = client.post(
            "/internal/conversation", json=PAYLOAD, headers={"Authorization": f"Bearer {SECRET}"}
        )
        assert response.status_code == (200 if enabled else 503)
        if enabled:
            assert response.json()["questionId"] == "q-required"
            assert "confirmationId" not in response.json()


def test_decision_is_stateless_deterministic_and_filters_skipped():
    first = decision()
    assert decision() == first
    questions = [
        {
            "questionId": "skipped",
            "field": "employee_count",
            "priority": 1,
            "required": True,
            "skipped": True,
        }
    ]
    assert decision(questions=questions).reason == "NO_ELIGIBLE_QUESTION"


def test_unknown_fields_are_rejected():
    with pytest.raises(ValidationError):
        decision(confirmedFields=["annual_turnover"])
    with pytest.raises(ValidationError):
        ConversationRequest.model_validate({**deepcopy(PAYLOAD), "unexpected": "ignored?"})


def test_header_revision_mismatch_is_rejected(tmp_path):
    settings = Settings(
        _env_file=None,
        app_env="test",
        temp_directory=tmp_path,
        internal_api_enabled=True,
        ai_service_secret=SECRET,
        conversation_ai_enabled=True,
    )
    with TestClient(create_app(settings)) as client:
        response = client.post(
            "/internal/conversation",
            json=PAYLOAD,
            headers={"Authorization": f"Bearer {SECRET}", "X-Input-Revision": "2"},
        )
        assert response.status_code == 409


@pytest.mark.parametrize(
    ("language", "expected"),
    [("en", "How many employees?"), ("hi", "कितने कर्मचारी हैं?"), ("mr", "किती कर्मचारी आहेत?")],
)
def test_wording_is_exactly_backend_supplied(language, expected):
    question = {
        "questionId": "q",
        "field": "employee_count",
        "priority": 1,
        "required": True,
        "wording": {
            "en": "How many employees?",
            "hi": "कितने कर्मचारी हैं?",
            "mr": "किती कर्मचारी आहेत?",
        },
    }
    result = decision(language=language, questions=[question])
    assert result.message == expected
    assert decision(language=language, questions=[{**question, "wording": {}}]).message is None


def test_question_wording_rejects_blank_and_control_characters():
    question = {"questionId": "q", "field": "employee_count", "priority": 1, "required": True}
    for wording in ("  ", "bad\nquestion"):
        with pytest.raises(ValidationError):
            decision(questions=[{**question, "wording": {"en": wording}}])
