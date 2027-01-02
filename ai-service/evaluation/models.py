"""Strict offline manifest and privacy-conscious aggregate report models."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr, model_validator

Module = Literal[
    "ASR",
    "OCR",
    "NLP",
    "CONVERSATION",
    "RETRIEVAL",
    "RANKING",
    "GROUNDING",
    "CITATIONS",
    "TTS",
    "END_TO_END",
]
Mode = Literal["MOCK", "OFFLINE_REAL", "AUTHORIZED_REMOTE", "HUMAN"]
Unit = Literal["ratio", "milliseconds"]

SafeName = Annotated[StrictStr, Field(min_length=1, max_length=80, pattern=r"^[A-Za-z0-9_.-]+$")]
Category = Literal[
    "UDYAM_CERTIFICATE",
    "GST_CERTIFICATE",
    "PAN_CARD",
    "AADHAAR_CARD",
    "BANK_STATEMENT",
    "BUSINESS_INVOICE",
    "ELECTRICITY_BILL",
    "ITR_DOCUMENT",
    "SHOP_ACT_CERTIFICATE",
    "FINANCIAL_STATEMENT",
    "OTHER",
    "UNKNOWN",
]


class Sample(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    sample_id: SafeName
    reference_text_path: StrictStr = Field(min_length=1, max_length=256)
    prediction_text_path: StrictStr = Field(min_length=1, max_length=256)
    category: Category
    predicted_category: Category
    latency_ms: Annotated[float, Field(ge=0, le=3_600_000, allow_inf_nan=False)] | None = None


class Dataset(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    dataset_id: SafeName
    dataset_version: SafeName
    module: Literal["OCR"]
    data_origin: Literal["SYNTHETIC", "CONSENTED"]
    license_or_permission: StrictStr = Field(min_length=1, max_length=200)
    consent_confirmed: StrictBool
    prediction_mode: Literal["MOCK", "OFFLINE_REAL", "AUTHORIZED_REMOTE", "HUMAN"]
    model_provider: (
        Literal["MOCK", "LOCAL", "GROQ", "GEMINI", "OPENAI", "OLLAMA", "OTHER"] | None
    ) = None
    model_alias: SafeName | None = None
    model_revision: SafeName | None = None
    prompt_version: SafeName | None = None
    processing_version: SafeName | None = None
    sample_count: Annotated[StrictInt, Field(ge=1, le=1000)]
    samples: list[Sample] = Field(min_length=1, max_length=1000)

    @model_validator(mode="after")
    def validate_samples(self) -> "Dataset":
        if (
            len(self.samples) != self.sample_count
            or len({s.sample_id for s in self.samples}) != self.sample_count
        ):
            raise ValueError("Invalid sample count or duplicate ID")
        if self.prediction_mode == "MOCK" and self.model_provider not in (None, "MOCK"):
            raise ValueError("Mock predictions cannot claim a real provider")
        if self.data_origin == "CONSENTED" and not self.consent_confirmed:
            raise ValueError("Consent is required")
        return self


class Metric(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    value: float | None
    unit: Unit
    numerator: Annotated[StrictInt, Field(ge=0)] | None = None
    denominator: Annotated[StrictInt, Field(ge=0)] | None = None
    reason: str | None = None

    @model_validator(mode="after")
    def validate_value(self) -> "Metric":
        import math

        if self.value is None and not self.reason:
            raise ValueError("Missing metric requires a reason")
        if self.value is not None and (not math.isfinite(self.value) or self.reason is not None):
            raise ValueError("Invalid metric")
        return self


class EvaluationReport(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    module: Module
    status: Literal["PARTIAL", "BLOCKED", "NOT_EVALUATED"]
    mode: Mode
    sample_count: Annotated[StrictInt, Field(ge=0)]
    dataset_id: SafeName | None = None
    dataset_version: SafeName | None = None
    dataset_sha256: Annotated[StrictStr, Field(pattern=r"^[0-9a-f]{64}$")] | None = None
    prediction_sha256: Annotated[StrictStr, Field(pattern=r"^[0-9a-f]{64}$")] | None = None
    data_origin: Literal["SYNTHETIC", "CONSENTED"] | None = None
    model_provider: (
        Literal["MOCK", "LOCAL", "GROQ", "GEMINI", "OPENAI", "OLLAMA", "OTHER"] | None
    ) = None
    model_alias: SafeName | None = None
    model_revision: SafeName | None = None
    prompt_version: SafeName | None = None
    processing_version: SafeName | None = None
    metrics: dict[str, Metric] = Field(default_factory=dict)
    reason: str | None = None
    limitations: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_report(self) -> "EvaluationReport":
        if self.status == "PARTIAL" and (
            not self.sample_count
            or not self.dataset_id
            or not self.dataset_version
            or not self.dataset_sha256
            or not self.prediction_sha256
            or not self.metrics
        ):
            raise ValueError("Measured reports require dataset and metric details")
        if self.status != "PARTIAL" and (self.sample_count or self.metrics or not self.reason):
            raise ValueError("Unavailable reports must not contain measurements")
        return self
