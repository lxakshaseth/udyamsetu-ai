"""Extract only explicitly labelled allowed fields, retaining exact source text."""

import re
from collections.abc import Iterable

from app.schemas.contracts import DocumentCandidate, DocumentField
from app.services.document.pdf_reader import TextPage

_LABELS: dict[DocumentField, re.Pattern[str]] = {
    "business_name": re.compile(
        r"(?im)^\s*(?:enterprise name|legal business name|business name)\s*:\s*([^\r\n]{1,200})\s*$"
    ),
    "employee_count": re.compile(
        r"(?im)^\s*(?:number of employees|employee count)\s*:\s*(\d{1,7})\s*$"
    ),
    "active_sites": re.compile(r"(?im)^\s*(?:number of sites|active sites)\s*:\s*(\d{1,7})\s*$"),
    "site_address": re.compile(
        r"(?im)^\s*(?:site address|business address)\s*:\s*([^\r\n]{1,200})\s*$"
    ),
}


def extract_candidates(
    pages: Iterable[TextPage], allowed: list[DocumentField]
) -> list[DocumentCandidate]:
    result: list[DocumentCandidate] = []
    for page in pages:
        for name in allowed:
            pattern = _LABELS.get(name)
            if not pattern:
                continue
            for match in pattern.finditer(page.text):
                raw = match.group(1).strip()
                if not raw:
                    continue
                value: str | int = int(raw) if name in {"employee_count", "active_sites"} else raw
                result.append(
                    DocumentCandidate(
                        field=name,
                        value=value,
                        source_page=page.page_number,
                        source_quote=match.group(0).strip(),
                    )
                )
                if len(result) >= 1000:
                    return result
    return result
