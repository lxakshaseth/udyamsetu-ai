"""Best-effort masking for logs and review interfaces, not a complete PII detector."""

import re

_AADHAAR = re.compile(r"(?<!\d)(\d{4})[ -]?(\d{4})[ -]?(\d{4})(?!\d)")
_PAN = re.compile(r"(?<![A-Z0-9])([A-Z]{5})(\d{4})([A-Z])(?![A-Z0-9])", re.IGNORECASE)
_ACCOUNT = re.compile(r"(?i)(account(?:\s+(?:number|no))?\s*[:#-]?\s*)(\d{9,18})(?!\d)")


def mask_pii(text: str) -> str:
    text = _PAN.sub(lambda m: m.group(1) + "****" + m.group(3), text)
    text = _ACCOUNT.sub(lambda m: m.group(1) + "*" * (len(m.group(2)) - 4) + m.group(2)[-4:], text)
    return _AADHAAR.sub(lambda m: "XXXX XXXX " + m.group(3), text)
