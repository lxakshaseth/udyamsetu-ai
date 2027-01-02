from app.core.config import Settings
from app.core.exceptions import AppError
from app.modules.llm.models import GenerationRequest


def validate_budget(request: GenerationRequest, settings: Settings) -> None:
    if not request.input_text.strip() or len(request.input_text) > settings.llm_max_input_chars:
        raise AppError(422, "TOKEN_BUDGET_EXCEEDED", "Input exceeds configured limit.")
    if len(request.authorized_context) > settings.llm_max_context_chars:
        raise AppError(422, "TOKEN_BUDGET_EXCEEDED", "Context exceeds configured limit.")
    if request.max_output_tokens < 1 or request.max_output_tokens > settings.llm_max_output_tokens:
        raise AppError(422, "TOKEN_BUDGET_EXCEEDED", "Output exceeds configured limit.")
