from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    StrictStr,
    field_validator,
    model_validator,
)
from pydantic.alias_generators import to_camel

from app.core.config import Language

FieldName = Literal["business_name", "active_sites", "employee_count", "designated_contact"]
DocumentField = Literal[
    "business_name", "active_sites", "employee_count", "designated_contact", "site_address"
]
Provider = Literal["groq", "gemini", "openai", "ollama"]
NonNegative = Annotated[StrictInt, Field(ge=0)]
Positive = Annotated[StrictInt, Field(ge=1)]
Text = Annotated[StrictStr, Field(min_length=1, max_length=50000, pattern=r"\S")]
Confidence = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False, strict=True)]


class Contract(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class Metadata(Contract):
    request_id: UUID
    schema_version: Literal["1.0"]
    case_id: UUID
    input_revision: NonNegative
    processing_version: Positive = 1


class RequestMetadata(Metadata):
    correlation_id: UUID | None = None
    operation_id: UUID | None = None
    deadline_at: datetime | None = None

    @field_validator("deadline_at", mode="before")
    @classmethod
    def valid_deadline_input(cls, value: object) -> object:
        if value is not None and not isinstance(value, (str, datetime)):
            raise ValueError("Invalid deadline")
        return value


class ProviderPolicy(Contract):
    primary_provider: Provider
    allowed_providers: list[Provider] = Field(min_length=1, max_length=4)
    external_fallback_allowed: StrictBool = False
    local_fallback_allowed: StrictBool = False
    operation: Literal["FACT_EXTRACTION", "PASSAGE_RANKING", "DECISION_EXPLANATION"]


class ConversationContext(Contract):
    confirmed_facts: dict[FieldName, StrictStr | StrictBool | StrictInt]
    pending_clarifications: list[StrictStr] = Field(default_factory=list, max_length=0)


class FactsRequest(RequestMetadata):
    processing_version: Positive
    turn_id: UUID
    transcript: Text
    language: Language
    allowed_fields: list[FieldName] = Field(max_length=4)
    context: ConversationContext

    @model_validator(mode="after")
    def fields_match(self) -> "FactsRequest":
        if len(set(self.allowed_fields)) != len(self.allowed_fields):
            raise ValueError("Duplicate allowed fields")
        if not set(self.context.confirmed_facts).issubset(self.allowed_fields):
            raise ValueError("Context field is not allowed")
        for field, value in self.context.confirmed_facts.items():
            if field == "business_name" and (
                not isinstance(value, str) or not value.strip() or len(value.strip()) > 200
            ):
                raise ValueError("Invalid business name")
            if field == "designated_contact" and type(value) is not bool:
                raise ValueError("Invalid contact")
            if field in {"active_sites", "employee_count"}:
                if type(value) is int:
                    count = value
                elif (
                    isinstance(value, str)
                    and value.strip().isascii()
                    and value.strip().isdigit()
                    and len(value.strip()) <= 16
                ):
                    count = int(value.strip())
                else:
                    raise ValueError("Invalid count")
                if count < 0 or count > 9007199254740991:
                    raise ValueError("Invalid count")
        return self


class InternalFactsRequest(FactsRequest):
    provider_policy: ProviderPolicy | None = None
    allowed_units: dict[FieldName, list[StrictStr]] | None = None

    @model_validator(mode="after")
    def validate_units(self) -> "InternalFactsRequest":
        expected = {"active_sites": "sites", "employee_count": "employees"}
        for field, units in (self.allowed_units or {}).items():
            if (
                field not in self.allowed_fields
                or field not in expected
                or units != [expected[field]]
            ):
                raise ValueError("Unsupported units")
        return self


class CandidateFact(Contract):
    field: FieldName
    value: StrictStr | StrictBool | StrictInt | None
    value_type: Literal["STRING", "INTEGER", "NUMBER", "BOOLEAN"]
    unit: StrictStr | None = None
    source_quote: StrictStr | None = Field(default=None, min_length=1, max_length=5000)
    confidence: Confidence | None = None


class FactsResponse(Metadata):
    processing_version: Positive
    turn_id: UUID
    candidates: list[CandidateFact] = Field(max_length=100)
    ambiguities: list[StrictStr] = Field(max_length=0)
    proposed_corrections: list[StrictStr] = Field(max_length=0)
    clarifications: list[StrictStr] = Field(max_length=0)


class AsrRequest(RequestMetadata):
    processing_version: Positive
    turn_id: UUID
    audio_reference: StrictStr = Field(min_length=1, max_length=4096)
    language_hints: list[Language] = Field(min_length=1, max_length=3)
    mime_type: Literal["audio/webm", "audio/wav", "audio/mpeg", "audio/mp4"] | None = None
    # Existing backend ASR contract does not include MIME type.


class TranscriptSegment(Contract):
    start_ms: NonNegative
    end_ms: NonNegative
    text: StrictStr = Field(max_length=50000)

    @model_validator(mode="after")
    def valid_times(self) -> "TranscriptSegment":
        if self.end_ms < self.start_ms:
            raise ValueError("Invalid segment")
        return self


class AsrResponse(Metadata):
    processing_version: Positive
    turn_id: UUID
    transcript: Text
    language: Language
    confidence: Confidence | None = None
    segments: list[TranscriptSegment] = Field(max_length=1000)


class DocumentRequest(RequestMetadata):
    processing_version: Positive
    document_id: UUID
    document_reference: StrictStr = Field(min_length=1, max_length=4096)
    mime_type: Literal["application/pdf", "image/jpeg", "image/png", "image/webp"]
    document_type: StrictStr = Field(min_length=1, max_length=100)
    language_hints: list[Language] = Field(max_length=3)
    allowed_fields: list[DocumentField] = Field(max_length=5)


class Region(Contract):
    x: float = Field(ge=0, le=1, allow_inf_nan=False, strict=True)
    y: float = Field(ge=0, le=1, allow_inf_nan=False, strict=True)
    width: float = Field(gt=0, le=1, allow_inf_nan=False, strict=True)
    height: float = Field(gt=0, le=1, allow_inf_nan=False, strict=True)

    @model_validator(mode="after")
    def inside_page(self) -> "Region":
        if self.x + self.width > 1 or self.y + self.height > 1:
            raise ValueError("Region outside page")
        return self


class DocumentPage(Contract):
    page_number: Positive
    text: StrictStr = Field(max_length=100000)
    method: Literal["NATIVE_TEXT", "OCR", "HYBRID", "MANUAL"]
    confidence: Confidence | None = None


class DocumentCandidate(Contract):
    field: DocumentField
    value: StrictStr | StrictInt | StrictBool | None
    source_page: Positive
    source_quote: StrictStr | None = Field(default=None, min_length=1, max_length=10000)
    region: Region | None = None
    confidence: Confidence | None = None


class DocumentResponse(Metadata):
    processing_version: Positive
    document_id: UUID
    extraction_method: Literal["NATIVE_TEXT", "OCR", "HYBRID", "MANUAL"]
    page_count: Annotated[StrictInt, Field(ge=1, le=50)]
    pages: list[DocumentPage] = Field(max_length=50)
    candidates: list[DocumentCandidate] = Field(max_length=1000)
    unreadable_fields: list[StrictStr] = Field(max_length=1000)
    warnings: list[StrictStr] = Field(max_length=1000)


class Passage(Contract):
    passage_id: UUID
    source_version: StrictStr = Field(min_length=1, max_length=100)
    excerpt: Text


class RankingRequest(RequestMetadata):
    question: Text
    language: Language
    passages: list[Passage] = Field(min_length=1, max_length=100)
    provider_policy: ProviderPolicy | None = None

    @model_validator(mode="after")
    def unique_passages(self) -> "RankingRequest":
        if len({p.passage_id for p in self.passages}) != len(self.passages):
            raise ValueError("Duplicate passages")
        return self


class EmbeddingRequest(RequestMetadata):
    texts: list[Annotated[StrictStr, Field(min_length=1, max_length=4000, pattern=r"\S")]] = Field(
        min_length=1, max_length=16
    )


class EmbeddingResponse(Metadata):
    model_version: StrictStr
    dimensions: Positive
    vectors: list[list[float]]


class RankedPassage(Contract):
    passage_id: UUID
    score: Confidence


class RankingResponse(Metadata):
    ranked_passages: list[RankedPassage] = Field(max_length=100)


class DecisionSummary(Contract):
    route: StrictStr | None = Field(max_length=50)
    ready: StrictBool
    readiness: Literal["READY", "BLOCKED", "INCOMPLETE", "NEEDS_REVIEW"]
    missing: list[StrictStr] = Field(max_length=100)
    retained: list[StrictStr] = Field(max_length=100)


class AllowedPassage(Contract):
    passage_id: UUID
    rule_code: StrictStr = Field(min_length=1, max_length=100)
    excerpt: Text


class ExplanationRequest(RequestMetadata):
    evaluation_id: UUID
    output_language: Language
    decision: DecisionSummary
    allowed_facts: dict[FieldName, StrictInt | StrictBool | StrictStr]
    allowed_passages: list[AllowedPassage] = Field(max_length=100)
    allowed_next_actions: list[StrictStr] = Field(max_length=100)
    provider_policy: ProviderPolicy | None = None

    @model_validator(mode="after")
    def unique_passages(self) -> "ExplanationRequest":
        if len({p.passage_id for p in self.allowed_passages}) != len(self.allowed_passages):
            raise ValueError("Duplicate passages")
        return self


class ExplanationClaim(Contract):
    claim_id: StrictStr = Field(min_length=1, max_length=100)
    reference_ids: list[UUID] = Field(max_length=100)


class ExplanationResponse(Metadata):
    evaluation_id: UUID
    language: Language
    summary: Text
    claims: list[ExplanationClaim] = Field(max_length=100)
    next_action: StrictStr | None = None


class TtsRequest(RequestMetadata):
    evaluation_id: UUID
    language: Language
    text: Text
    voice_preference: Literal["default"] = "default"


class TtsResponseMetadata(Metadata):
    evaluation_id: UUID
    content_type: Literal["audio/mpeg", "audio/wav"]
    byte_length: Positive


class UsageMetadata(Contract):
    provider: Provider | None = None
    model: StrictStr | None = Field(default=None, max_length=100)
    input_tokens: NonNegative | None = None
    output_tokens: NonNegative | None = None
    total_tokens: NonNegative | None = None
    audio_duration_ms: NonNegative | None = None
    processed_pages: NonNegative | None = None
    generated_characters: NonNegative | None = None
    latency_ms: NonNegative | None = None
    attempt_number: Positive | None = None
    source: Literal["PROVIDER_REPORTED", "ESTIMATED"] | None = None
