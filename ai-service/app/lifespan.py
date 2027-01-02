import logging
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from tempfile import TemporaryDirectory
from time import monotonic

import httpx
from fastapi import FastAPI

from app.core.config import ROOT, Settings
from app.core.logging import configure_logging
from app.modules.llm.orchestrator import LLMOrchestrator
from app.providers.llm.provider_registry import ProviderRegistry
from app.services.asr.local_whisper import LocalWhisper
from app.services.capability_service import CapabilityService
from app.services.concurrency_service import ConcurrencyService
from app.services.local_embeddings import LocalEmbeddings


def make_lifespan(settings: Settings) -> Callable[[FastAPI], AbstractAsyncContextManager[None]]:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        configure_logging(settings)
        logging.getLogger("uvicorn.access").disabled = True
        app.state.ready = False
        app.state.started = monotonic()
        app.state.capabilities = CapabilityService(settings)
        app.state.concurrency = ConcurrencyService(settings)
        registry = ProviderRegistry(settings)
        local_asr = (
            LocalWhisper(settings.asr_local_model_directory)
            if settings.asr_local_processing_enabled and settings.asr_local_model_directory
            else None
        )
        try:
            app.state.local_embeddings = (
                LocalEmbeddings(settings.embeddings_model_directory, settings.embeddings_dimensions)
                if settings.embeddings_local_enabled and settings.embeddings_model_directory
                else None
            )
            app.state.local_asr = local_asr
            app.state.llm_registry = registry
            app.state.llm_orchestrator = LLMOrchestrator(
                settings, registry, getattr(app.state, "metrics", None)
            )
            root = settings.temp_directory
            if not root.is_absolute():
                root = ROOT / root
            root.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(prefix="ai-service-", dir=root) as temporary:
                app.state.temp_directory = temporary
                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(settings.request_timeout_seconds),
                    limits=httpx.Limits(max_connections=settings.max_concurrent_requests),
                    follow_redirects=False,
                    trust_env=False,
                ) as client:
                    app.state.http_client = client
                    app.state.ready = True
                    yield
        finally:
            app.state.ready = False
            if local_asr:
                await local_asr.close()
            await registry.close()

    return lifespan
