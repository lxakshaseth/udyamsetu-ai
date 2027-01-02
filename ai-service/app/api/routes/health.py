from datetime import UTC, datetime
from time import monotonic

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app.services.capability_service import CapabilityService

router = APIRouter(prefix="/health", tags=["health"])


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class HealthResponse(CamelModel):
    service: str
    version: str
    status: str
    uptime_seconds: int
    timestamp: datetime


class LiveResponse(CamelModel):
    status: str


class Capabilities(CamelModel):
    transcription: bool = False
    fact_extraction: bool = False
    document_processing: bool = False
    ranking: bool = False
    explanation: bool = False
    text_to_speech: bool = False


class ReadyResponse(CamelModel):
    status: str
    capabilities: Capabilities


@router.get("", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(
        service=settings.app_name,
        version=settings.app_version,
        status="healthy",
        uptime_seconds=max(
            0, int(monotonic() - getattr(request.app.state, "started", monotonic()))
        ),
        timestamp=datetime.now(UTC),
    )


@router.get("/live", response_model=LiveResponse)
async def live() -> LiveResponse:
    return LiveResponse(status="alive")


@router.get("/ready", response_model=ReadyResponse)
async def ready(request: Request, response: Response) -> ReadyResponse:
    initialized = bool(getattr(request.app.state, "ready", False))
    if not initialized:
        response.status_code = 503
    service = getattr(
        request.app.state, "capabilities", CapabilityService(request.app.state.settings)
    )
    return ReadyResponse(
        status="ready" if initialized else "unavailable",
        capabilities=Capabilities.model_validate(service.availability()),
    )
