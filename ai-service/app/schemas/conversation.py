"""Versioned proposal contract; the backend owns authorization and state."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StrictBool, StrictInt, StrictStr, field_validator, model_validator

from app.core.config import Language
from app.schemas.contracts import Contract, FieldName, RequestMetadata

Action = Literal["ASK_QUESTION", "REQUEST_CONFIRMATION", "HUMAN_ASSISTANCE", "PAUSE", "NO_ACTION"]
QuestionId = Annotated[StrictStr, Field(min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_.-]+$")]


class QuestionCandidate(Contract):
    question_id: QuestionId
    field: FieldName
    priority: Annotated[StrictInt, Field(ge=0, le=100)]
    required: StrictBool
    dependencies: list[FieldName] = Field(default_factory=list, max_length=4)
    previous_attempts: Annotated[StrictInt, Field(ge=0, le=100)] = 0
    skipped: StrictBool = False
    wording: dict[Language, Annotated[StrictStr, Field(min_length=1, max_length=300)]] = Field(
        default_factory=dict, max_length=3
    )

    @field_validator("wording")
    @classmethod
    def valid_wording(cls, values: dict[Language, str]) -> dict[Language, str]:
        if any(
            not value.strip() or any(ord(ch) < 32 or ord(ch) == 127 for ch in value)
            for value in values.values()
        ):
            raise ValueError("Invalid question wording")
        return values


class PendingConfirmation(Contract):
    confirmation_id: UUID
    case_id: UUID
    input_revision: Annotated[StrictInt, Field(ge=0)]
    field: FieldName


class ConversationRequest(RequestMetadata):
    turn_id: UUID
    language: Language
    signal: Literal["NONE", "HUMAN_ASSISTANCE", "PAUSE"] = "NONE"
    allowed_actions: list[Action] = Field(max_length=5)
    confirmed_fields: list[FieldName] = Field(max_length=4)
    pending_candidate_fields: list[FieldName] = Field(max_length=4)
    pending_confirmations: list[PendingConfirmation] = Field(max_length=10)
    unresolved_conflict: StrictBool = False
    questions: list[QuestionCandidate] = Field(max_length=50)

    @model_validator(mode="after")
    def validate_context(self) -> "ConversationRequest":
        if len(set(self.allowed_actions)) != len(self.allowed_actions):
            raise ValueError("Duplicate actions")
        if len({q.question_id for q in self.questions}) != len(self.questions):
            raise ValueError("Duplicate question IDs")
        if any(
            p.case_id != self.case_id or p.input_revision != self.input_revision
            for p in self.pending_confirmations
        ):
            raise ValueError("Invalid confirmation reference")
        if len({p.confirmation_id for p in self.pending_confirmations}) != len(
            self.pending_confirmations
        ):
            raise ValueError("Duplicate confirmations")
        if len(set(self.confirmed_fields)) != len(self.confirmed_fields):
            raise ValueError("Duplicate confirmed fields")
        if len(set(self.pending_candidate_fields)) != len(self.pending_candidate_fields):
            raise ValueError("Duplicate candidate fields")
        return self


class ConversationResponse(Contract):
    request_id: UUID
    schema_version: Literal["1.0"]
    case_id: UUID
    turn_id: UUID
    input_revision: Annotated[StrictInt, Field(ge=0)]
    processing_version: Annotated[StrictInt, Field(ge=1)]
    language: Language
    action: Action
    reason: Literal[
        "USER_REQUEST",
        "PENDING_CONFIRMATION",
        "MULTIPLE_CONFIRMATIONS",
        "CONFIRMATION_REFERENCE_REQUIRED",
        "UNRESOLVED_CONFLICT",
        "MISSING_REQUIRED_FACT",
        "OPTIONAL_QUESTION",
        "NO_ELIGIBLE_QUESTION",
        "ACTION_NOT_AUTHORIZED",
    ]
    question_id: QuestionId | None = None
    target_field: FieldName | None = None
    confirmation_id: UUID | None = None
    message: Annotated[StrictStr, Field(min_length=1, max_length=300)] | None = None
