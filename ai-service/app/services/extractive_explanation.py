"""Return one verbatim caller-supplied excerpt without interpreting its contents."""

from app.schemas.contracts import ExplanationClaim, ExplanationRequest, ExplanationResponse
from app.services.response_validation import validate_explanation_response

_LABELS = {
    "en": ("Evaluation status", "Source excerpt", "No source excerpt was supplied."),
    "hi": ("मूल्यांकन स्थिति", "स्रोत अंश", "कोई स्रोत अंश उपलब्ध नहीं कराया गया।"),
    "mr": ("मूल्यांकन स्थिती", "स्रोत उतारा", "स्रोत उतारा उपलब्ध करून दिलेला नाही."),
}


def expected_extractive(request: ExplanationRequest) -> tuple[str, list[ExplanationClaim]]:
    status, source, missing = _LABELS[request.output_language]
    summary = f"{status}: {request.decision.readiness}."
    claims: list[ExplanationClaim] = []
    if request.allowed_passages:
        passage = request.allowed_passages[0]
        summary += f"\n{source}:\n{passage.excerpt}"
        claims.append(
            ExplanationClaim(claim_id="source-excerpt-1", reference_ids=[passage.passage_id])
        )
    else:
        summary += f"\n{missing}"
    return summary, claims


def verify_extractive(request: ExplanationRequest, response: ExplanationResponse) -> None:
    validate_explanation_response(request, response)
    summary, claims = expected_extractive(request)
    if response.summary != summary or response.claims != claims or response.next_action is not None:
        raise ValueError("Unverified extractive explanation")


def explain_extractive(request: ExplanationRequest) -> ExplanationResponse:
    summary, claims = expected_extractive(request)
    response = ExplanationResponse(
        request_id=request.request_id,
        schema_version=request.schema_version,
        case_id=request.case_id,
        input_revision=request.input_revision,
        processing_version=request.processing_version,
        evaluation_id=request.evaluation_id,
        language=request.output_language,
        summary=summary,
        claims=claims,
        next_action=None,
    )
    verify_extractive(request, response)
    return response
