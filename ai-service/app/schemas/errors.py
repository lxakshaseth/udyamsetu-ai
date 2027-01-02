from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ErrorDetail(BaseModel):
    code: str
    message: str
    retryable: bool | None = None
    details: list[dict[str, str]] | None = None


class ErrorEnvelope(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
    success: bool = False
    error: ErrorDetail
    request_id: str
    schema_version: str = Field(default="1.0")
