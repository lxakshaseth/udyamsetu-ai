import httpx
from groq import AsyncGroq

from app.modules.llm.models import GenerationRequest, GenerationResult, Usage
from app.modules.llm.structured_generation import parse_json
from app.providers.llm.provider_errors import ProviderError, normalize_exception


class GroqProvider:
    name = "groq"

    def __init__(self, model: str, api_key: str, client: AsyncGroq | None = None) -> None:
        self.model = model
        self.client = client or AsyncGroq(
            api_key=api_key,
            base_url="https://api.groq.com/openai/v1",
            max_retries=0,
            http_client=httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=30),
        )

    async def generate(
        self, request: GenerationRequest, system: str, input_data: str
    ) -> GenerationResult:
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": input_data},
                ],
                response_format={"type": "json_object"},
                max_completion_tokens=request.max_output_tokens,
            )
            if not response.choices:
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            choice = response.choices[0]
            if choice.finish_reason == "length":
                raise ProviderError("PROVIDER_OUTPUT_TRUNCATED")
            if choice.finish_reason not in ("stop",):
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            output = parse_json(choice.message.content or "", request.response_schema)
            usage = response.usage
            stats = (
                Usage(
                    input_tokens=usage.prompt_tokens,
                    output_tokens=usage.completion_tokens,
                    total_tokens=usage.total_tokens,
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
        await self.client.close()
