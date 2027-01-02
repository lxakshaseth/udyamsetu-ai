import re

from app.services.asr.number_normalizer import number_candidates


def quality_flags(text: str) -> set[str]:
    flags: set[str] = set()
    if not text.strip():
        flags.add("NO_SPEECH_DETECTED")
    # Devanagari words may end in combining marks, which are not Python regex
    # word characters. A trailing \b therefore misses ordinary Hindi/Marathi.
    if re.search(r"(?<!\w)(?:sorry|actually|nahi|नहीं|म्हणजे)(?!\w)", text, re.IGNORECASE):
        flags.add("POSSIBLE_CORRECTION")
    if len({item.value for item in number_candidates(text)}) > 1:
        flags.add("AMBIGUOUS_NUMBER")
    return flags
