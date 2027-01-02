import httpx2
from openai import AsyncOpenAI

from app.modules.llm.models import GenerationRequest, GenerationResult, Usage
from app.providers.llm.provider_errors import ProviderError, normalize_exception


class OpenAIProvider:
    name = "openai"

    def __init__(self, model: str, api_key: str, client: AsyncOpenAI | None = None) -> None:
        self.model = model
        self.client = client or AsyncOpenAI(
            api_key=api_key,
            base_url="https://api.openai.com/v1",
            max_retries=0,
            http_client=httpx2.AsyncClient(trust_env=False, follow_redirects=False, timeout=30),
        )

    async def generate(
        self, request: GenerationRequest, system: str, input_data: str
    ) -> GenerationResult:
        try:
            response = await self.client.responses.parse(
                model=self.model,
                instructions=system,
                input=input_data,
                text_format=request.response_schema,
                max_output_tokens=request.max_output_tokens,
            )
            if response.status == "incomplete":
                raise ProviderError("PROVIDER_OUTPUT_TRUNCATED")
            if response.status != "completed" or response.output_parsed is None:
                raise ProviderError("PROVIDER_RESPONSE_INVALID")
            output = request.response_schema.model_validate(
                response.output_parsed.model_dump(), strict=True
            )
            usage = response.usage
            stats = (
                Usage(
                    input_tokens=usage.input_tokens,
                    output_tokens=usage.output_tokens,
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
