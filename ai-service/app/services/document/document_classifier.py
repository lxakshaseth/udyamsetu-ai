"""Deterministic document classification; ambiguous results remain unknown."""

_RULES: dict[str, tuple[str, ...]] = {
    "UDYAM_CERTIFICATE": ("udyam registration", "enterprise name", "msme"),
    "GST_CERTIFICATE": ("goods and services tax", "gstin", "registration certificate"),
    "BANK_STATEMENT": ("opening balance", "closing balance", "transaction date", "debit", "credit"),
    "BUSINESS_INVOICE": ("invoice number", "invoice date", "taxable value", "total amount"),
    "ELECTRICITY_BILL": ("electricity bill", "consumer number", "billing period"),
    "ITR_DOCUMENT": ("income tax return", "assessment year", "acknowledgement number"),
    "SHOP_ACT_CERTIFICATE": (
        "shops and establishments",
        "registration certificate",
        "establishment",
    ),
    "FINANCIAL_STATEMENT": ("balance sheet", "profit and loss", "financial statement"),
    "PAN_CARD": ("income tax department", "permanent account number", "govt. of india"),
    "AADHAAR_CARD": ("government of india", "aadhaar", "unique identification"),
}


def classify(text: str) -> str:
    lowered = text.casefold()
    scores = {name: sum(term in lowered for term in terms) for name, terms in _RULES.items()}
    best = max(scores.values(), default=0)
    winners = [name for name, score in scores.items() if score == best]
    return winners[0] if best >= 2 and len(winners) == 1 else "UNKNOWN"
