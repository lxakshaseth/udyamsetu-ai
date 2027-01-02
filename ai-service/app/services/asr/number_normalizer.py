"""Conservative numeric candidates: the transcript itself is never rewritten."""

import re
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation


@dataclass(frozen=True)
class NumberCandidate:
    text: str = field(repr=False)
    start: int
    end: int
    value: Decimal


_WORDS = {
    "ek": "1",
    "do": "2",
    "dhai": "2.5",
    "teen": "3",
    "das": "10",
    "dus": "10",
    "pachaas": "50",
    "pachas": "50",
    "one": "1",
    "two": "2",
    "fifty": "50",
}
_PATTERN = re.compile(
    r"(?<!\w)(?P<half>saadhe\s+)?(?P<number>\d+(?:\.\d+)?|ek|do|dhai|teen|das|dus|"
    r"pachaas|pachas|one|two|fifty)\s+(?P<scale>hazaar|thousand|lakh|crore)(?!\w)",
    re.IGNORECASE,
)
_SCALE = {"hazaar": 1000, "thousand": 1000, "lakh": 100000, "crore": 10000000}


def number_candidates(text: str) -> list[NumberCandidate]:
    results = []
    for match in _PATTERN.finditer(text):
        number = match.group("number").lower()
        try:
            value = Decimal(_WORDS.get(number, number))
        except InvalidOperation:
            continue
        if match.group("half"):
            if number not in {"ek", "do", "teen"}:
                continue
            value += Decimal("0.5")
        value *= _SCALE[match.group("scale").lower()]
        results.append(NumberCandidate(match.group(), match.start(), match.end(), value))
    return results
