import json

from pydantic import BaseModel, ValidationError

from app.providers.llm.provider_errors import ProviderError


def parse_json[T: BaseModel](content: str, schema: type[T], max_bytes: int = 1_000_000) -> T:
    if not content or len(content.encode("utf-8")) > max_bytes:
        raise ProviderError("PROVIDER_RESPONSE_INVALID")

    def reject_constant(_: str) -> None:
        raise ValueError("Non-finite number")

    def unique_object(pairs: list[tuple[str, object]]) -> dict[str, object]:
        result: dict[str, object] = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate key")
            result[key] = value
        return result

    try:
        data = json.loads(content, parse_constant=reject_constant, object_pairs_hook=unique_object)
        return schema.model_validate(data, strict=True)
    except (ValueError, ValidationError):
        raise ProviderError("STRUCTURED_OUTPUT_INVALID") from None
