import ipaddress
import re
from urllib.parse import unquote, urlsplit
from uuid import UUID

from app.core.config import Settings
from app.core.exceptions import AppError
from app.schemas.contracts import ProviderPolicy


def validate_provider(policy: ProviderPolicy | None, operation: str, settings: Settings) -> None:
    # No policy means no provider may be invoked; no provider execution exists in AI-02.
    if policy is None:
        return
    allowed = set(policy.allowed_providers) & set(settings.allowed_llm_providers)
    if policy.operation != operation or policy.primary_provider not in allowed:
        raise AppError(403, "PROVIDER_NOT_ALLOWED", "Provider is not authorized.")
    if policy.external_fallback_allowed and not settings.external_fallback_enabled:
        raise AppError(403, "PROVIDER_NOT_ALLOWED", "Provider is not authorized.")
    if policy.local_fallback_allowed and not settings.local_fallback_enabled:
        raise AppError(403, "PROVIDER_NOT_ALLOWED", "Provider is not authorized.")


def validate_reference(value: str, settings: Settings) -> None:
    # Opaque synthetic references are syntax only; no lookup or retrieval is implemented.
    if value.startswith("ref:"):
        try:
            reference = value[4:]
            if str(UUID(reference)) == reference.lower():
                return
        except ValueError:
            pass
        raise AppError(422, "INVALID_FILE_REFERENCE", "Invalid file reference.")
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").lower()
        path = unquote(parts.path)
        if (
            parts.scheme != "https"
            or not host
            or host not in {item.lower() for item in settings.trusted_file_hosts}
            or parts.username
            or parts.password
            or parts.fragment
            or parts.port not in (None, 443)
            or "\\" in path
            or "%" in path
            or any(ord(ch) < 32 for ch in path)
            or any(part in {".", ".."} for part in path.split("/"))
            or not re.fullmatch(
                r"/storage/v1/object/sign/(udyamsetu-audio-temp|udyamsetu-evidence)/[^/]+/.+", path
            )
        ):
            raise ValueError("invalid")
        try:
            ipaddress.ip_address(host)
        except ValueError:
            pass
        else:
            raise ValueError("IP literals are not permitted")
        if host in {"localhost", "metadata.google.internal"} or host.endswith(".localhost"):
            raise ValueError("local host")
    except ValueError as exc:
        raise AppError(422, "INVALID_FILE_REFERENCE", "Invalid file reference.") from exc
