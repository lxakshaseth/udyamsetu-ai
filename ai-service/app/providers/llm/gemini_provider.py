from google import genai
from google.genai import types

from app.modules.llm.models import GenerationRequest, GenerationResult, Usage
from app.modules.llm.structured_generation import parse_json
from app.providers.llm.provider_errors import ProviderError, normalize_exception


class GeminiProvider:
    name = "gemini"

    def __init__(self, model: str, api_key: str, client: genai.Client | None = None) -> None:
        self.model = model
        self.client = client or genai.Client(
            api_key=api_key,
            vertexai=False,
            http_options=types.HttpOptions(
                base_url="https://generativelanguage.googleapis.com",
                api_version="v1beta",
                async_client_args={"trust_env": False, "follow_redirects": False},
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )

    async def generate(
        self, request: GenerationRequest, system: str, input_data: str
    ) -> GenerationResult:
        try:
            response = await self.client.aio.models.generate_content(
                model=self.model,
                contents=input_data,
                config=types.GenerateContentConfig(
                    system_instruction=system,
                    response_mime_type="application/json",
                    response_json_schema=request.response_schema.model_json_schema(),
                    max_output_tokens=request.max_output_tokens,
                ),
            )
            if not response.candidates:
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            reason = str(response.candidates[0].finish_reason or "")
            if reason not in ("STOP", "FinishReason.STOP"):
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            output = parse_json(response.text or "", request.response_schema)
            usage = response.usage_metadata
            stats = (
                Usage(
                    input_tokens=usage.prompt_token_count,
                    output_tokens=usage.candidates_token_count,
                    total_tokens=usage.total_token_count,
                    source="PROVIDER_REPORTED",
                )
                if usage
                else Usage()
            )
            return GenerationResult(self.name, self.model, output, stats)
        except ProviderError:
            raise
        except Exception as exc:
            raise normalize_exception(exc) from None

    async def close(self) -> None:
        await self.client.aio.aclose()
