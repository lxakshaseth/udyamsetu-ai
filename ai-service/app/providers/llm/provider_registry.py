from app.core.config import Settings
from app.providers.llm.base import StructuredProvider


class ProviderRegistry:
    def __init__(self, settings: Settings) -> None:
        self.providers: dict[str, StructuredProvider] = {}
        if not settings.llm_enabled:
            return
        if settings.groq_enabled:
            from app.providers.llm.groq_provider import GroqProvider

            self.providers["groq"] = GroqProvider(
                settings.groq_model, settings.groq_api_key.get_secret_value()
            )
        if settings.gemini_enabled:
            from app.providers.llm.gemini_provider import GeminiProvider

            self.providers["gemini"] = GeminiProvider(
                settings.gemini_model, settings.gemini_api_key.get_secret_value()
            )
        if settings.openai_enabled:
            from app.providers.llm.openai_provider import OpenAIProvider

            self.providers["openai"] = OpenAIProvider(
                settings.openai_model, settings.openai_api_key.get_secret_value()
            )
        if settings.ollama_enabled:
            from app.providers.llm.ollama_provider import OllamaProvider

            self.providers["ollama"] = OllamaProvider(
                settings.ollama_model, settings.ollama_base_url
            )

    async def close(self) -> None:
        for provider in self.providers.values():
            await provider.close()
