from enum import StrEnum

from app.core.config import Settings


class CapabilityState(StrEnum):
    DISABLED = "DISABLED"
    NOT_IMPLEMENTED = "NOT_IMPLEMENTED"
    INITIALIZING = "INITIALIZING"
    AVAILABLE = "AVAILABLE"
    DEGRADED = "DEGRADED"
    UNAVAILABLE = "UNAVAILABLE"


class CapabilityService:
    """Flags are configuration only and never imply a working provider."""

    def __init__(self, settings: Settings) -> None:
        self.local_facts_configured = settings.fact_extraction_enabled
        self.local_asr_configured = settings.asr_local_processing_enabled
        self.lexical_ranking_configured = (
            settings.ranking_enabled and settings.lexical_ranking_enabled
        )
        self.extractive_explanation_configured = (
            settings.explanation_enabled and settings.extractive_explanation_enabled
        )
        self.asr_model_directory = settings.asr_local_model_directory
        self.configured = {
            "transcription": settings.asr_enabled,
            "factExtraction": settings.llm_enabled,
            "documentProcessing": settings.document_processing_enabled,
            "ranking": settings.ranking_enabled,
            "explanation": settings.explanation_enabled,
            "textToSpeech": settings.tts_enabled,
        }

    def states(self) -> dict[str, CapabilityState]:
        result = {
            name: CapabilityState.NOT_IMPLEMENTED if enabled else CapabilityState.DISABLED
            for name, enabled in self.configured.items()
        }
        if self.local_facts_configured:
            result["factExtraction"] = CapabilityState.DEGRADED
        if self.lexical_ranking_configured:
            result["ranking"] = CapabilityState.DEGRADED
        if self.extractive_explanation_configured:
            result["explanation"] = CapabilityState.DEGRADED
        if self.local_asr_configured:
            import importlib.util
            import shutil

            path = self.asr_model_directory
            files = ("model.bin", "config.json", "tokenizer.json", "preprocessor_config.json")
            ready = bool(path and all((path / name).is_file() for name in files))
            ready = ready and bool(shutil.which("ffprobe"))
            ready = ready and importlib.util.find_spec("faster_whisper") is not None
            # Presence checks alone cannot verify that media or the model will work.
            result["transcription"] = (
                CapabilityState.DEGRADED if ready else CapabilityState.UNAVAILABLE
            )
        return result

    def availability(self) -> dict[str, bool]:
        return {name: state == CapabilityState.AVAILABLE for name, state in self.states().items()}
