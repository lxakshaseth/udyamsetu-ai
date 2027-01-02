import hmac
import re

from app.core.config import Settings

BEARER = re.compile(r"^Bearer ([!-~]{1,1024})$", re.IGNORECASE)


def valid_service_credential(value: str | None, settings: Settings) -> bool:
    match = BEARER.fullmatch(value or "")
    if not match:
        return False
    candidate = match.group(1).encode("ascii")
    current = settings.ai_service_secret.get_secret_value().encode("ascii")
    previous = settings.ai_service_previous_secret.get_secret_value().encode("ascii")
    matches_current = hmac.compare_digest(candidate, current)
    matches_previous = hmac.compare_digest(candidate, previous)
    return bool(current) and (matches_current or (bool(previous) and matches_previous))
