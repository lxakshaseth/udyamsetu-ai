"""Narrow, evidence-backed deterministic extraction for the existing client contract."""

import re
import unicodedata

from app.schemas.contracts import CandidateFact, FactsRequest, FactsResponse
from app.services.response_validation import validate_facts_response

# Full-utterance patterns intentionally abstain from mixed claims, questions and corrections.
_COUNT_PATTERNS = (
    (
        "employee_count",
        "employees",
        re.compile(
            r"(?:there\s+(?:are|is)\s+|we\s+have\s+|i\s+have\s+)?(?P<count>\d{1,16})\s+employees?[.!]?",
            re.I,
        ),
    ),
    (
        "active_sites",
        "sites",
        re.compile(
            r"(?:there\s+(?:are|is)\s+|we\s+have\s+|i\s+have\s+)?(?P<count>\d{1,16})\s+active\s+sites?[.!]?",
            re.I,
        ),
    ),
    (
        "employee_count",
        "employees",
        re.compile(r"(?:मेरे\s+पास\s+)?(?P<count>\d{1,16})\s+कर्मचारी\s+हैं[।.!]?"),
    ),
)


def extract_facts(request: FactsRequest) -> FactsResponse:
    transcript = request.transcript
    clean = transcript.strip()
    candidates: list[CandidateFact] = []
    for field, unit, pattern in _COUNT_PATTERNS:
        if field not in request.allowed_fields or field in request.context.confirmed_facts:
            continue
        match = pattern.fullmatch(clean)
        if match is None:
            continue
        try:
            value = int("".join(str(unicodedata.decimal(c)) for c in match.group("count")))
        except ValueError:
            continue
        if value > 9007199254740991:
            continue
        candidates.append(
            CandidateFact(
                field=field,
                value=value,
                value_type="INTEGER",
                unit=unit,
                source_quote=match.group(0),
            )
        )
        break
    if (
        not candidates
        and "business_name" in request.allowed_fields
        and "business_name" not in request.context.confirmed_facts
    ):
        match = re.fullmatch(r"business name:\s*(?P<name>[^\r\n]{1,200})", clean, re.I)
        if (
            match
            and match.group("name").strip()
            and not re.search(r"(?i)\b(?:sorry|actually|instead|correction|nahi|nahin)\b", clean)
            and not re.search(r"[,;?]", match.group("name"))
        ):
            candidates.append(
                CandidateFact(
                    field="business_name",
                    value=match.group("name").strip(),
                    value_type="STRING",
                    source_quote=match.group(0),
                )
            )
    if (
        not candidates
        and "designated_contact" in request.allowed_fields
        and "designated_contact" not in request.context.confirmed_facts
    ):
        if re.fullmatch(r"we have a designated contact[.!]?", clean, re.I):
            candidates.append(
                CandidateFact(
                    field="designated_contact", value=True, value_type="BOOLEAN", source_quote=clean
                )
            )
        elif re.fullmatch(r"we do not have a designated contact[.!]?", clean, re.I):
            candidates.append(
                CandidateFact(
                    field="designated_contact",
                    value=False,
                    value_type="BOOLEAN",
                    source_quote=clean,
                )
            )
    response = FactsResponse(
        request_id=request.request_id,
        schema_version=request.schema_version,
        case_id=request.case_id,
        turn_id=request.turn_id,
        input_revision=request.input_revision,
        processing_version=request.processing_version,
        candidates=candidates,
        ambiguities=[],
        proposed_corrections=[],
        clarifications=[],
    )
    validate_facts_response(request, response)
    return response
