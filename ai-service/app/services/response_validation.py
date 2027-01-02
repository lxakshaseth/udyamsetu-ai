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


def matching_correlation(
    request: FactsRequest | DocumentRequest | RankingRequest | ExplanationRequest,
    response: FactsResponse | DocumentResponse | RankingResponse | ExplanationResponse,
) -> None:
    for field in (
        "request_id",
        "schema_version",
        "case_id",
        "input_revision",
        "processing_version",
    ):
        if getattr(request, field) != getattr(response, field):
            raise ValueError("Response metadata mismatch")


def validate_facts_response(request: FactsRequest, response: FactsResponse) -> None:
    matching_correlation(request, response)
    if request.turn_id != response.turn_id:
        raise ValueError("Response identity mismatch")
    expected = {
        "business_name": (str, "STRING", None),
        "active_sites": (int, "INTEGER", "sites"),
        "employee_count": (int, "INTEGER", "employees"),
        "designated_contact": (bool, "BOOLEAN", None),
    }
    seen: set[str] = set()
    for item in response.candidates:
        if (
            item.field not in request.allowed_fields
            or item.field in request.context.confirmed_facts
            or item.field in seen
        ):
            raise ValueError("Unauthorized field")
        seen.add(item.field)
        typ, name, unit = expected[item.field]
        if type(item.value) is not typ or item.value_type != name or item.unit not in (None, unit):
            raise ValueError("Invalid candidate")
        if typ is int and (
            not isinstance(item.value, int) or item.value < 0 or item.value > 9007199254740991
        ):
            raise ValueError("Invalid count")
        if item.field == "business_name" and (
            not isinstance(item.value, str)
            or not item.value.strip()
            or len(item.value.strip()) > 200
        ):
            raise ValueError("Invalid business name")
        if not item.source_quote or item.source_quote not in request.transcript:
            raise ValueError("Invalid provenance")


def validate_document_response(request: DocumentRequest, response: DocumentResponse) -> None:
    matching_correlation(request, response)
    if request.document_id != response.document_id:
        raise ValueError("Response identity mismatch")
    pages = {page.page_number: page for page in response.pages}
    if (
        len(pages) != len(response.pages)
        or len(pages) > response.page_count
        or any(number > response.page_count for number in pages)
    ):
        raise ValueError("Invalid pages")
    for candidate in response.candidates:
        page = pages.get(candidate.source_page)
        if (
            candidate.field not in request.allowed_fields
            or not page
            or (candidate.source_quote and candidate.source_quote not in page.text)
        ):
            raise ValueError("Invalid provenance")


def validate_ranking_response(request: RankingRequest, response: RankingResponse) -> None:
    matching_correlation(request, response)
    ids = [p.passage_id for p in response.ranked_passages]
    if len(ids) != len(set(ids)) or not set(ids).issubset({p.passage_id for p in request.passages}):
        raise ValueError("Invalid passage")


def validate_explanation_response(
    request: ExplanationRequest, response: ExplanationResponse
) -> None:
    matching_correlation(request, response)
    if (
        response.evaluation_id != request.evaluation_id
        or response.language != request.output_language
    ):
        raise ValueError("Invalid explanation metadata")
    if (
        response.next_action is not None
        and response.next_action not in request.allowed_next_actions
    ):
        raise ValueError("Invalid next action")
    allowed = {p.passage_id for p in request.allowed_passages}
    if any(not set(claim.reference_ids).issubset(allowed) for claim in response.claims):
        raise ValueError("Invalid citation")


def validate_asr_response(request: AsrRequest, response: AsrResponse, max_length: int) -> None:
    for field in (
        "request_id",
        "schema_version",
        "case_id",
        "turn_id",
        "input_revision",
        "processing_version",
    ):
        if getattr(request, field) != getattr(response, field):
            raise ValueError("Response metadata mismatch")
    if len(response.transcript) > max_length:
        raise ValueError("Transcript exceeds limit")


def validate_tts_response(
    request: TtsRequest, response: TtsResponseMetadata, audio: bytes, max_bytes: int
) -> None:
    for field in (
        "request_id",
        "schema_version",
        "case_id",
        "evaluation_id",
        "input_revision",
        "processing_version",
    ):
        if getattr(request, field) != getattr(response, field):
            raise ValueError("Response metadata mismatch")
    if response.byte_length != len(audio) or len(audio) > max_bytes:
        raise ValueError("Invalid audio size")
