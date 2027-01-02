from typing import Protocol

from app.core.deadlines import Deadline
from app.schemas.contracts import (
    AsrRequest,
    AsrResponse,
    DocumentRequest,
    DocumentResponse,
    ExplanationRequest,
    ExplanationResponse,
    FactsRequest,
    FactsResponse,
    RankingRequest,
    RankingResponse,
    TtsRequest,
    TtsResponseMetadata,
)


class Provider(Protocol):
    @property
    def provider_id(self) -> str: ...

    @property
    def available(self) -> bool: ...


class ASRProvider(Provider, Protocol):
    async def transcribe(self, request: AsrRequest, deadline: Deadline) -> AsrResponse: ...


class LLMProvider(Provider, Protocol):
    async def generate_structured(
        self, request: FactsRequest, deadline: Deadline
    ) -> FactsResponse: ...


class DocumentProvider(Provider, Protocol):
    async def extract_document(
        self, request: DocumentRequest, deadline: Deadline
    ) -> DocumentResponse: ...


class RankingProvider(Provider, Protocol):
    async def rank_passages(
        self, request: RankingRequest, deadline: Deadline
    ) -> RankingResponse: ...


class ExplanationProvider(Provider, Protocol):
    async def explain_decision(
        self, request: ExplanationRequest, deadline: Deadline
    ) -> ExplanationResponse: ...


class TTSProvider(Provider, Protocol):
    async def synthesize(
        self, request: TtsRequest, deadline: Deadline
    ) -> tuple[TtsResponseMetadata, bytes]: ...
