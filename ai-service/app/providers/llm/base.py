from typing import Protocol

from app.modules.llm.models import GenerationRequest, GenerationResult


class StructuredProvider(Protocol):
    name: str
    model: str

    async def generate(
        self, request: GenerationRequest, system: str, input_data: str
    ) -> GenerationResult: ...

    async def close(self) -> None: ...
