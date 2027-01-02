"""Deterministic stateless recommendations from backend-authorized context."""

from app.schemas.conversation import ConversationRequest, ConversationResponse


def decide(request: ConversationRequest) -> ConversationResponse:
    action = "NO_ACTION"
    reason = "NO_ELIGIBLE_QUESTION"
    question_id = None
    target_field = None
    confirmation_id = None
    message = None
    allowed = set(request.allowed_actions)
    if request.signal != "NONE":
        if request.signal in allowed:
            action, reason = request.signal, "USER_REQUEST"
        else:
            reason = "ACTION_NOT_AUTHORIZED"
    elif request.unresolved_conflict:
        reason = "UNRESOLVED_CONFLICT"
    elif request.pending_confirmations:
        if len(request.pending_confirmations) > 1:
            reason = "MULTIPLE_CONFIRMATIONS"
        elif "REQUEST_CONFIRMATION" in allowed:
            pending = request.pending_confirmations[0]
            action, reason = "REQUEST_CONFIRMATION", "PENDING_CONFIRMATION"
            target_field, confirmation_id = pending.field, pending.confirmation_id
        else:
            reason = "ACTION_NOT_AUTHORIZED"
    elif request.pending_candidate_fields:
        reason = "CONFIRMATION_REFERENCE_REQUIRED"
    elif "ASK_QUESTION" in allowed:
        confirmed = set(request.confirmed_fields)
        pending_fields = set(request.pending_candidate_fields)
        eligible = [
            q
            for q in request.questions
            if q.field not in confirmed
            and q.field not in pending_fields
            and not q.skipped
            and q.previous_attempts < 2
            and set(q.dependencies) <= confirmed
        ]
        if eligible:
            question = sorted(eligible, key=lambda q: (not q.required, q.priority, q.question_id))[
                0
            ]
            action = "ASK_QUESTION"
            reason = "MISSING_REQUIRED_FACT" if question.required else "OPTIONAL_QUESTION"
            question_id, target_field = question.question_id, question.field
            message = question.wording.get(request.language)
    else:
        reason = "ACTION_NOT_AUTHORIZED"
    return ConversationResponse(
        request_id=request.request_id,
        schema_version=request.schema_version,
        case_id=request.case_id,
        turn_id=request.turn_id,
        input_revision=request.input_revision,
        processing_version=request.processing_version,
        language=request.language,
        action=action,
        reason=reason,
        question_id=question_id,
        target_field=target_field,
        confirmation_id=confirmation_id,
        message=message,
    )
