import json
from urllib.parse import urlsplit

import httpx

from app.modules.llm.models import GenerationRequest, GenerationResult, Usage
from app.modules.llm.structured_generation import parse_json
from app.providers.llm.provider_errors import ProviderError, normalize_exception


class OllamaProvider:
    name = "ollama"

    def __init__(self, model: str, base_url: str, client: httpx.AsyncClient | None = None) -> None:
        parsed = urlsplit(base_url)
        if (
            parsed.scheme != "http"
            or parsed.hostname not in {"localhost", "127.0.0.1", "::1"}
            or parsed.username
            or parsed.password
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("Invalid local provider origin")
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.client = client or httpx.AsyncClient(follow_redirects=False, trust_env=False)

    async def generate(
        self, request: GenerationRequest, system: str, input_data: str
    ) -> GenerationResult:
        try:
            body = {
                "model": self.model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": input_data},
                ],
                "format": request.response_schema.model_json_schema(),
                "stream": False,
                "options": {"num_predict": request.max_output_tokens},
            }
            async with self.client.stream(
                "POST", self.base_url + "/api/chat", json=body
            ) as response:
                response.raise_for_status()
                chunks = bytearray()
                async for chunk in response.aiter_bytes():
                    chunks.extend(chunk)
                    if len(chunks) > 1_000_000:
                        raise ProviderError("PROVIDER_RESPONSE_INVALID")
            parsed = json.loads(chunks)
            if (
                not isinstance(parsed, dict)
                or parsed.get("done") is not True
                or parsed.get("done_reason") != "stop"
            ):
                raise ProviderError("PROVIDER_OUTPUT_TRUNCATED")
            message = parsed.get("message")
            if not isinstance(message, dict) or not isinstance(message.get("content"), str):
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            output = parse_json(message["content"], request.response_schema)
            input_tokens, output_tokens = parsed.get("prompt_eval_count"), parsed.get("eval_count")
            if type(input_tokens) is not int or input_tokens < 0:
                input_tokens = None
            if type(output_tokens) is not int or output_tokens < 0:
                output_tokens = None
            stats = Usage(
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                source="PROVIDER_REPORTED"
                if input_tokens is not None or output_tokens is not None
                else "UNKNOWN",
            )
            return GenerationResult(self.name, self.model, output, stats)
        except ProviderError:
            raise
        except Exception as exc:
            raise normalize_exception(exc) from None

    async def close(self) -> None:
        await self.client.aclose()
