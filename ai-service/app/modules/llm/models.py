from dataclasses import dataclass, field
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.core.deadlines import Deadline
from app.schemas.contracts import ProviderPolicy


@dataclass(frozen=True)
class GenerationRequest:
    request_id: UUID
    operation_id: UUID
    correlation_id: UUID
    operation: Literal["FACT_EXTRACTION", "DECISION_EXPLANATION"]
    prompt_id: Literal["facts-v1", "explanation-v1", "diagnostic-v1"]
    input_text: str = field(repr=False)
    authorized_context: str = field(repr=False)
    response_schema: type[BaseModel] = field(repr=False)
    policy: ProviderPolicy = field(repr=False)
    deadline: Deadline = field(repr=False)
    max_output_tokens: int = 500


@dataclass(frozen=True)
class Usage:
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    source: Literal["PROVIDER_REPORTED", "UNKNOWN"] = "UNKNOWN"


@dataclass(frozen=True)
class GenerationResult:
    provider: str
    model: str
    output: BaseModel = field(repr=False)
    usage: Usage = field(default_factory=Usage)
    attempts: int = 1
