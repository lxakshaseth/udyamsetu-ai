import json
from datetime import UTC
from typing import Annotated
from uuid import UUID

import httpx
import structlog
from fastapi import APIRouter, Depends, Request, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.authentication import valid_service_credential
from app.core.deadlines import Deadline
from app.core.exceptions import AppError
from app.schemas.contracts import (
    AsrRequest,
    AsrResponse,
    DocumentRequest,
    DocumentResponse,
    EmbeddingRequest,
    EmbeddingResponse,
    ExplanationRequest,
    ExplanationResponse,
    FactsRequest,
    FactsResponse,
    InternalFactsRequest,
    ProviderPolicy,
    RankingRequest,
    RankingResponse,
    RequestMetadata,
    TtsRequest,
    TtsResponseMetadata,
)
from app.schemas.conversation import ConversationRequest, ConversationResponse
from app.schemas.errors import ErrorEnvelope
from app.services.asr.audio_downloader import download_audio
from app.services.asr.audio_validator import inspect_audio
from app.services.conversation.dialogue_policy import decide
from app.services.extractive_explanation import explain_extractive
from app.services.facts.fact_extractor import extract_facts
from app.services.passage_ranking import rank_passages
from app.services.request_validation import validate_provider, validate_reference
from app.services.response_validation import validate_asr_response

bearer = HTTPBearer(auto_error=False, scheme_name="ServiceBearer")


async def authenticate(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Security(bearer)]
) -> None:
    if credentials is None or not valid_service_credential(
        f"{credentials.scheme} {credentials.credentials}", request.app.state.settings
    ):
        raise AppError(401, "AUTHENTICATION_REQUIRED", "Service authentication required.")


router = APIRouter(
    dependencies=[Depends(authenticate)],
    responses={
        401: {"model": ErrorEnvelope, "description": "Service authentication required"},
        409: {"model": ErrorEnvelope, "description": "Metadata mismatch"},
        422: {"model": ErrorEnvelope, "description": "Invalid request"},
        429: {"model": ErrorEnvelope, "description": "Capacity unavailable"},
        503: {"model": ErrorEnvelope, "description": "Capability disabled; no inference performed"},
        504: {"model": ErrorEnvelope, "description": "Deadline exceeded"},
    },
)


def header(request: Request, name: str) -> str | None:
    values = request.headers.getlist(name)
    if len(values) > 1:
        raise AppError(400, "INVALID_REQUEST_PAYLOAD", "Invalid request metadata.")
    return values[0] if values else None


def identifier(value: str | None) -> UUID | None:
    if value is None:
        return None
    try:
        parsed = UUID(value)
        if str(parsed) != value.lower():
            raise ValueError("Non-canonical UUID")
        return parsed
    except ValueError as exc:
        raise AppError(400, "INVALID_REQUEST_PAYLOAD", "Invalid request metadata.") from exc


def metadata(request: Request, payload: RequestMetadata) -> Deadline:
    headers = {
        "request_id": identifier(header(request, "x-request-id")),
        "correlation_id": identifier(header(request, "x-correlation-id")),
        "operation_id": identifier(header(request, "x-operation-id")),
    }
    idem = identifier(header(request, "idempotency-key"))
    if idem and headers["operation_id"] and idem != headers["operation_id"]:
        raise AppError(409, "METADATA_MISMATCH", "Request metadata is inconsistent.")
    if idem and payload.operation_id and idem != payload.operation_id:
        raise AppError(409, "METADATA_MISMATCH", "Request metadata is inconsistent.")
    for key, value in headers.items():
        body_value = getattr(payload, key)
        if value is not None and body_value is not None and value != body_value:
            raise AppError(409, "METADATA_MISMATCH", "Request metadata is inconsistent.")
    for name, expected in (
        ("x-schema-version", payload.schema_version),
        ("x-input-revision", str(payload.input_revision)),
        ("x-processing-version", str(payload.processing_version)),
    ):
        supplied = header(request, name)
        if supplied is not None and supplied != expected:
            raise AppError(409, "METADATA_MISMATCH", "Request metadata is inconsistent.")
    body_deadline = payload.deadline_at
    if body_deadline is not None and (
        body_deadline.tzinfo is None or body_deadline.utcoffset() is None
    ):
        raise AppError(400, "INVALID_DEADLINE", "Invalid deadline.")
    header_deadline = header(request, "x-deadline-at")
    if header_deadline and body_deadline:
        from datetime import datetime

        try:
            parsed = datetime.fromisoformat(header_deadline.replace("Z", "+00:00"))
            if (
                parsed.tzinfo is None
                or parsed.utcoffset() is None
                or parsed.astimezone(UTC) != body_deadline.astimezone(UTC)
            ):
                raise ValueError("mismatch")
        except ValueError as exc:
            raise AppError(409, "METADATA_MISMATCH", "Request metadata is inconsistent.") from exc
    if not headers["request_id"]:
        request.scope["state"]["request_id"] = str(payload.request_id)
        structlog.contextvars.bind_contextvars(requestId=str(payload.request_id))
    if payload.correlation_id and not headers["correlation_id"]:
        request.scope["state"]["correlation_id"] = str(payload.correlation_id)
        structlog.contextvars.bind_contextvars(correlationId=str(payload.correlation_id))
    config = request.app.state.settings
    return Deadline(
        header_deadline or (body_deadline.isoformat() if body_deadline else None),
        config.request_timeout_seconds,
        config.max_request_timeout_seconds,
    )


async def unavailable(
    request: Request,
    payload: RequestMetadata,
    group: str,
    policy: ProviderPolicy | None = None,
    operation: str = "",
) -> None:
    deadline = metadata(request, payload)
    settings = request.app.state.settings
    validate_provider(policy, operation, settings)
    async with request.app.state.concurrency.acquire(group, deadline):
        raise AppError(
            503, "CAPABILITY_DISABLED", "AI processing is not available.", retryable=False
        )


def check_languages(request: Request, *languages: str) -> None:
    if any(
        language not in request.app.state.settings.supported_languages for language in languages
    ):
        raise AppError(422, "UNSUPPORTED_LANGUAGE", "Unsupported language.")


@router.post(
    "/internal/asr",
    response_model=AsrResponse,
    response_model_exclude_none=True,
    tags=["Speech Recognition"],
    summary="Transcribe an authorized audio reference using the configured local provider",
)
async def asr(request: Request, payload: AsrRequest) -> AsrResponse:
    check_languages(request, *payload.language_hints)
    settings = request.app.state.settings
    validate_reference(payload.audio_reference, settings)
    local_asr = request.app.state.local_asr
    if not settings.asr_local_processing_enabled or local_asr is None:
        await unavailable(request, payload, "asr")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    async with request.app.state.concurrency.acquire("asr", deadline):
        try:
            async with deadline.timeout_context():
                # A dedicated pool prevents TLS reuse across hosts.
                async with httpx.AsyncClient(
                    timeout=10, follow_redirects=False, trust_env=False
                ) as client:
                    audio = await download_audio(
                        payload.audio_reference,
                        settings,
                        client,
                        settings.asr_max_audio_size_mb * 1024 * 1024,
                    )
                info = await inspect_audio(audio, payload.mime_type)
                result = await local_asr.transcribe(audio, "audio")
                if result.language not in settings.supported_languages:
                    raise AppError(
                        422, "ASR_TRANSCRIPTION_FAILED", "Language could not be determined."
                    )
                if any(
                    segment.end_ms > round(info.duration_seconds * 1000)
                    for segment in result.segments
                ):
                    raise AppError(
                        502, "ASR_TRANSCRIPTION_FAILED", "Invalid transcription timestamps."
                    )
                response = AsrResponse(
                    request_id=payload.request_id,
                    schema_version=payload.schema_version,
                    case_id=payload.case_id,
                    turn_id=payload.turn_id,
                    input_revision=payload.input_revision,
                    processing_version=payload.processing_version,
                    transcript=result.text,
                    language=result.language,
                    segments=[
                        {"start_ms": s.start_ms, "end_ms": s.end_ms, "text": s.text}
                        for s in result.segments
                    ],
                )
                validate_asr_response(payload, response, settings.max_text_length)
                return response
        except TimeoutError:
            raise AppError(504, "ASR_TIMEOUT", "Transcription deadline exceeded.") from None
        except ValueError:
            raise AppError(
                502, "ASR_TRANSCRIPTION_FAILED", "Invalid transcription response."
            ) from None


@router.post(
    "/internal/facts",
    response_model=FactsResponse,
    response_model_exclude_none=True,
    tags=["Fact Extraction"],
    summary="Extract supported facts when explicitly enabled",
)
async def facts(request: Request, payload: InternalFactsRequest) -> FactsResponse:
    return await facts_common(request, payload)


@router.post(
    "/v1/facts/extract",
    response_model=FactsResponse,
    response_model_exclude_none=True,
    tags=["Fact Extraction"],
    summary="NestJS compatibility path for supported facts",
)
async def facts_backend(request: Request, payload: FactsRequest) -> FactsResponse:
    return await facts_common(request, payload)


async def facts_common(request: Request, payload: FactsRequest) -> FactsResponse:
    config = request.app.state.settings
    if (
        len(payload.transcript) > config.max_text_length
        or len(json.dumps(payload.context.model_dump(), ensure_ascii=False))
        > config.max_context_chars
    ):
        raise AppError(422, "INVALID_REQUEST_PAYLOAD", "Request exceeds configured limits.")
    if payload.language not in config.supported_languages:
        raise AppError(422, "UNSUPPORTED_LANGUAGE", "Unsupported language.")
    policy = payload.provider_policy if isinstance(payload, InternalFactsRequest) else None
    if not config.fact_extraction_enabled:
        await unavailable(request, payload, "llm", policy, "FACT_EXTRACTION")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    validate_provider(policy, "FACT_EXTRACTION", config)
    async with request.app.state.concurrency.acquire("llm", deadline):
        deadline.ensure_not_expired()
        return extract_facts(payload)


@router.post(
    "/internal/conversation",
    response_model=ConversationResponse,
    response_model_exclude_none=True,
    tags=["Conversation"],
    summary="Recommend an authorized conversation action",
)
async def conversation(request: Request, payload: ConversationRequest) -> ConversationResponse:
    if not request.app.state.settings.conversation_ai_enabled:
        await unavailable(request, payload, "llm")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    async with request.app.state.concurrency.acquire("llm", deadline):
        deadline.ensure_not_expired()
        return decide(payload)


@router.post("/internal/embeddings", response_model=EmbeddingResponse, tags=["Retrieval"])
async def embeddings(request: Request, payload: EmbeddingRequest) -> EmbeddingResponse:
    service = request.app.state.local_embeddings
    if service is None:
        await unavailable(request, payload, "llm")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    async with request.app.state.concurrency.acquire("llm", deadline):
        deadline.ensure_not_expired()
        vectors = await service.encode(payload.texts)
        deadline.ensure_not_expired()
    return EmbeddingResponse(
        request_id=payload.request_id,
        schema_version=payload.schema_version,
        case_id=payload.case_id,
        input_revision=payload.input_revision,
        processing_version=payload.processing_version,
        model_version=request.app.state.settings.embeddings_model_version,
        dimensions=request.app.state.settings.embeddings_dimensions,
        vectors=vectors,
    )


@router.post(
    "/internal/document",
    response_model=DocumentResponse,
    tags=["Document Intelligence"],
    summary="Validate a document request; processing is disabled",
)
async def document(request: Request, payload: DocumentRequest) -> None:
    check_languages(request, *payload.language_hints)
    validate_reference(payload.document_reference, request.app.state.settings)
    await unavailable(request, payload, "document")


@router.post(
    "/internal/rank",
    response_model=RankingResponse,
    tags=["Passage Ranking"],
    summary="Rank authorized passages when explicitly enabled",
)
async def rank(request: Request, payload: RankingRequest) -> RankingResponse:
    check_languages(request, payload.language)
    config = request.app.state.settings
    if (
        len(payload.question) > config.max_text_length
        or len(payload.passages) > config.max_passages
        or any(len(p.excerpt) > config.max_passage_length for p in payload.passages)
    ):
        raise AppError(422, "INVALID_REQUEST_PAYLOAD", "Request exceeds configured limits.")
    if not (config.ranking_enabled and config.lexical_ranking_enabled):
        await unavailable(request, payload, "llm", payload.provider_policy, "PASSAGE_RANKING")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    validate_provider(payload.provider_policy, "PASSAGE_RANKING", config)
    async with request.app.state.concurrency.acquire("llm", deadline):
        deadline.ensure_not_expired()
        return rank_passages(payload)


@router.post(
    "/internal/explain",
    response_model=ExplanationResponse,
    tags=["Decision Explanation"],
    summary="Return an authorized source excerpt when explicitly enabled",
)
async def explain(request: Request, payload: ExplanationRequest) -> ExplanationResponse:
    check_languages(request, payload.output_language)
    config = request.app.state.settings
    if len(payload.allowed_passages) > config.max_passages or any(
        len(p.excerpt) > config.max_passage_length for p in payload.allowed_passages
    ):
        raise AppError(422, "INVALID_REQUEST_PAYLOAD", "Request exceeds configured limits.")
    if not (config.explanation_enabled and config.extractive_explanation_enabled):
        await unavailable(request, payload, "llm", payload.provider_policy, "DECISION_EXPLANATION")
        raise AppError(503, "CAPABILITY_DISABLED", "AI processing is not available.")
    deadline = metadata(request, payload)
    validate_provider(payload.provider_policy, "DECISION_EXPLANATION", config)
    async with request.app.state.concurrency.acquire("llm", deadline):
        deadline.ensure_not_expired()
        return explain_extractive(payload)


@router.post(
    "/internal/tts",
    response_model=TtsResponseMetadata,
    tags=["Text to Speech"],
    summary="Validate a TTS request; processing is disabled",
)
async def tts(request: Request, payload: TtsRequest) -> None:
    check_languages(request, payload.language)
    if len(payload.text) > request.app.state.settings.max_tts_text_length:
        raise AppError(422, "INVALID_REQUEST_PAYLOAD", "Request exceeds configured limits.")
    await unavailable(request, payload, "llm")
