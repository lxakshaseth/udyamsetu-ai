"""Decimal-only estimates using explicitly supplied, versioned pricing."""

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, localcontext


@dataclass(frozen=True)
class Price:
    provider: str
    model: str
    version: str
    input_per_million: Decimal
    output_per_million: Decimal
    cached_input_per_million: Decimal | None = None
    currency: str = "USD"

    def __post_init__(self) -> None:
        values = [self.input_per_million, self.output_per_million, self.cached_input_per_million]
        if not self.provider or not self.model or not self.version or self.currency != "USD":
            raise ValueError("Invalid pricing configuration")
        for value in values:
            if value is None:
                continue
            if not isinstance(value, Decimal) or not value.is_finite() or value < 0:
                raise ValueError("Invalid pricing configuration")
            exponent = value.as_tuple().exponent
            if not isinstance(exponent, int) or exponent < -12 or value.adjusted() > 12:
                raise ValueError("Invalid pricing configuration")


def estimate_cost(
    price: Price | None,
    *,
    input_tokens: int | None,
    output_tokens: int | None,
    cached_input_tokens: int | None = None,
) -> Decimal | None:
    if price is None or input_tokens is None or output_tokens is None:
        return None
    counts = (input_tokens, output_tokens, cached_input_tokens)
    if any(
        value is not None and (type(value) is not int or value < 0 or value > 1_000_000_000_000)
        for value in counts
    ):
        raise ValueError("Invalid token usage")
    if cached_input_tokens is None:
        # Some providers report a total that includes unknown cached usage.
        if price.cached_input_per_million is not None:
            return None
        cached_input_tokens = 0
    if cached_input_tokens > input_tokens:
        raise ValueError("Cached usage exceeds input usage")
    if cached_input_tokens and price.cached_input_per_million is None:
        return None
    try:
        with localcontext() as context:
            context.prec = 80
            return (
                (input_tokens - cached_input_tokens) * price.input_per_million
                + output_tokens * price.output_per_million
                + cached_input_tokens * (price.cached_input_per_million or Decimal(0))
            ) / Decimal(1_000_000)
    except InvalidOperation:
        raise ValueError("Invalid cost calculation") from None
