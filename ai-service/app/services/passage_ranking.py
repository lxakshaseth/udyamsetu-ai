"""Deterministic lexical ranking of passages already authorized by the caller."""

import unicodedata

from app.schemas.contracts import RankedPassage, RankingRequest, RankingResponse
from app.services.response_validation import validate_ranking_response


def tokens(text: str) -> set[str]:
    words: set[str] = set()
    current: list[str] = []
    for char in unicodedata.normalize("NFC", text).casefold():
        if unicodedata.category(char)[0] in {"L", "M", "N"}:
            current.append(char)
        elif current:
            words.add("".join(current))
            current.clear()
    if current:
        words.add("".join(current))
    return words


def rank_passages(request: RankingRequest) -> RankingResponse:
    query = tokens(request.question)
    ranked: list[RankedPassage] = []
    if query:
        for passage in request.passages:
            overlap = len(query & tokens(passage.excerpt))
            if overlap:
                ranked.append(
                    RankedPassage(passage_id=passage.passage_id, score=overlap / len(query))
                )
    ranked.sort(key=lambda passage: (-passage.score, str(passage.passage_id)))
    response = RankingResponse(
        request_id=request.request_id,
        schema_version=request.schema_version,
        case_id=request.case_id,
        input_revision=request.input_revision,
        processing_version=request.processing_version,
        ranked_passages=ranked,
    )
    validate_ranking_response(request, response)
    return response
