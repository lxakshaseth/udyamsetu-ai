from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]
Language = Literal["en", "hi", "mr"]


def default_providers() -> list[Literal["groq", "gemini", "openai", "ollama"]]:
    return ["groq"]


def default_fallback_order() -> list[Literal["groq", "gemini", "openai", "ollama"]]:
    return ["groq", "gemini", "openai", "ollama"]


def default_languages() -> list[Language]:
    return ["en", "hi", "mr"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "UdyamSetu AI Service"
    app_version: str = "1.0.0"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    debug: bool = False
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    log_format: Literal["console", "json"] = "console"
    docs_enabled: bool | None = None
    ai_service_secret: SecretStr = SecretStr("")
    ai_service_schema_version: Literal["1.0"] = "1.0"
    ai_service_previous_secret: SecretStr = SecretStr("")
    internal_api_enabled: bool = False
    metrics_enabled: bool = False
    metrics_auth_token: SecretStr = SecretStr("")
    max_request_timeout_seconds: float = Field(default=120, gt=0, le=600)
    capacity_wait_seconds: float = Field(default=0.1, gt=0, le=5)
    max_concurrent_llm_requests: int = Field(default=5, ge=1, le=100)
    max_concurrent_asr_requests: int = Field(default=2, ge=1, le=100)
    max_concurrent_document_requests: int = Field(default=2, ge=1, le=100)
    max_passages: int = Field(default=25, ge=1, le=100)
    max_passage_length: int = Field(default=4000, ge=1, le=10000)
    max_tts_text_length: int = Field(default=3000, ge=1, le=10000)
    allowed_llm_providers: list[Literal["groq", "gemini", "openai", "ollama"]] = Field(
        default_factory=default_providers
    )
    trusted_file_hosts: list[str] = Field(default_factory=list)
    backend_url: str = "http://localhost:4000"
    default_language: Language = "en"
    supported_languages: list[Language] = Field(default_factory=default_languages)
    request_timeout_seconds: float = Field(default=30, gt=0, le=300)
    max_request_size_mb: int = Field(default=12, ge=1, le=100)
    max_text_length: int = Field(default=5000, ge=1, le=50000)
    max_context_chars: int = Field(default=12000, ge=1, le=100000)
    max_concurrent_requests: int = Field(default=10, ge=1, le=100)
    temp_directory: Path = ROOT / ".runtime" / "tmp"
    llm_enabled: bool = False
    fact_extraction_enabled: bool = False
    conversation_ai_enabled: bool = False
    primary_llm_provider: Literal["groq", "gemini", "openai", "ollama"] = "groq"
    groq_enabled: bool = False
    gemini_enabled: bool = False
    openai_enabled: bool = False
    ollama_enabled: bool = False
    groq_model: str = ""
    gemini_model: str = ""
    openai_model: str = ""
    ollama_model: str = ""
    ollama_base_url: str = "http://localhost:11434"
    llm_fallback_order: list[Literal["groq", "gemini", "openai", "ollama"]] = Field(
        default_factory=default_fallback_order
    )
    llm_max_output_tokens: int = Field(default=1500, ge=1, le=8192)
    llm_max_context_tokens: int = Field(default=32768, ge=256, le=1000000)
    llm_max_input_chars: int = Field(default=5000, ge=1, le=50000)
    llm_max_context_chars: int = Field(default=12000, ge=1, le=100000)
    llm_max_transient_retries: int = Field(default=1, ge=0, le=3)
    llm_initial_backoff_seconds: float = Field(default=0.5, gt=0, le=30)
    llm_max_backoff_seconds: float = Field(default=5, gt=0, le=60)
    llm_circuit_failure_threshold: int = Field(default=5, ge=1, le=100)
    llm_circuit_reset_seconds: float = Field(default=30, gt=0, le=3600)
    asr_enabled: bool = False
    asr_local_processing_enabled: bool = False
    asr_local_model_directory: Path | None = None
    asr_max_audio_size_mb: int = Field(default=10, ge=1, le=10)
    ocr_enabled: bool = False
    document_processing_enabled: bool = False
    ranking_enabled: bool = False
    explanation_enabled: bool = False
    lexical_ranking_enabled: bool = False
    extractive_explanation_enabled: bool = False
    embeddings_local_enabled: bool = False
    embeddings_model_directory: Path | None = None
    embeddings_model_version: str = ""
    embeddings_dimensions: int = Field(default=384, ge=1, le=4096)
    tts_enabled: bool = False
    tts_azure_enabled: bool = False
    tts_remote_processing_enabled: bool = False
    azure_speech_region: str = ""
    azure_speech_key: SecretStr = SecretStr("")
    tts_azure_voice_en: str = ""
    tts_azure_voice_hi: str = ""
    tts_azure_voice_mr: str = ""
    external_fallback_enabled: bool = False
    local_fallback_enabled: bool = False
    groq_api_key: SecretStr = SecretStr("")
    gemini_api_key: SecretStr = SecretStr("")
    openai_api_key: SecretStr = SecretStr("")

    @field_validator("trusted_file_hosts")
    @classmethod
    def validate_trusted_hosts(cls, values: list[str]) -> list[str]:
        import ipaddress
        import re

        result: list[str] = []
        for value in values:
            host = value.lower()
            if (
                not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?", host)
                or ".." in host
                or host == "localhost"
                or host.endswith(".localhost")
                or host == "metadata.google.internal"
            ):
                raise ValueError("Invalid trusted file host")
            try:
                ipaddress.ip_address(host)
            except ValueError:
                result.append(host)
            else:
                raise ValueError("IP literals are not permitted")
        if len(set(result)) != len(result):
            raise ValueError("Duplicate trusted file hosts")
        return result

    @field_validator("backend_url")
    @classmethod
    def validate_backend_url(cls, value: str) -> str:
        from urllib.parse import urlsplit

        parsed = urlsplit(value)
        try:
            _ = parsed.port
        except ValueError as exc:
            raise ValueError("Invalid backend URL") from exc
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
            or parsed.path not in {"", "/"}
            or any(ch.isspace() for ch in value)
        ):
            raise ValueError("Invalid backend URL")
        return value

    @model_validator(mode="after")
    def validate_configuration(self) -> "Settings":
        if self.embeddings_local_enabled:
            import re

            if (
                not self.embeddings_model_directory
                or not self.embeddings_model_directory.is_absolute()
                or not self.embeddings_model_directory.is_dir()
                or not re.fullmatch(
                    r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}", self.embeddings_model_version
                )
            ):
                raise ValueError(
                    "Local embeddings require an existing absolute model directory and version"
                )
        if self.default_language not in self.supported_languages or not self.supported_languages:
            raise ValueError("Default language must be supported")
        if len(set(self.supported_languages)) != len(self.supported_languages):
            raise ValueError("Duplicate languages")
        if self.app_env == "production" and self.debug:
            raise ValueError("Debug is not permitted in production")
        if self.request_timeout_seconds > self.max_request_timeout_seconds:
            raise ValueError("Default timeout exceeds maximum")
        if self.metrics_enabled:
            token = self.metrics_auth_token.get_secret_value()
            if (
                len(token) < 32
                or not token.isascii()
                or any(not 33 <= ord(ch) <= 126 for ch in token)
                or token
                in {
                    self.ai_service_secret.get_secret_value(),
                    self.ai_service_previous_secret.get_secret_value(),
                }
            ):
                raise ValueError("Invalid monitoring credential")
            if self.app_env == "production" and (
                len(set(token)) < 8
                or "placeholder" in token.lower()
                or "change-me" in token.lower()
            ):
                raise ValueError("Invalid production monitoring credential")
        if self.internal_api_enabled:
            for secret in (
                self.ai_service_secret.get_secret_value(),
                self.ai_service_previous_secret.get_secret_value(),
            ):
                if secret and (
                    len(secret) < 32
                    or not secret.isascii()
                    or any(not 33 <= ord(ch) <= 126 for ch in secret)
                ):
                    raise ValueError("Invalid service credential")
            current = self.ai_service_secret.get_secret_value()
            if not current:
                raise ValueError("Service credential is required")
            previous = self.ai_service_previous_secret.get_secret_value()
            if previous and previous == current:
                raise ValueError("Previous credential must be distinct")
            if self.app_env == "production":
                for secret in (current, previous):
                    if secret and (
                        len(set(secret)) < 8
                        or "placeholder" in secret.lower()
                        or "change-me" in secret.lower()
                    ):
                        raise ValueError("Invalid production credential")
        if self.asr_local_processing_enabled and (
            not self.asr_enabled
            or not self.asr_local_model_directory
            or not self.trusted_file_hosts
        ):
            raise ValueError(
                "Local ASR requires ASR_ENABLED, a model directory and trusted file hosts"
            )
        if self.tts_azure_enabled:
            import re

            voices = {
                "en-IN": self.tts_azure_voice_en,
                "hi-IN": self.tts_azure_voice_hi,
                "mr-IN": self.tts_azure_voice_mr,
            }
            if (
                not self.tts_enabled
                or not self.tts_remote_processing_enabled
                or not self.azure_speech_key.get_secret_value()
                or not re.fullmatch(r"[a-z0-9-]{1,40}", self.azure_speech_region)
                or not any(voices.values())
                or any(
                    voice and not re.fullmatch(re.escape(locale) + r"-[A-Za-z0-9]+Neural", voice)
                    for locale, voice in voices.items()
                )
            ):
                raise ValueError("Invalid Azure speech configuration")
        if len(set(self.llm_fallback_order)) != len(self.llm_fallback_order):
            raise ValueError("Duplicate fallback provider")
        if self.llm_initial_backoff_seconds > self.llm_max_backoff_seconds:
            raise ValueError("Invalid retry settings")
        if self.llm_enabled:
            import re
            from urllib.parse import urlsplit

            providers = {
                "groq": (self.groq_enabled, self.groq_model, self.groq_api_key.get_secret_value()),
                "gemini": (
                    self.gemini_enabled,
                    self.gemini_model,
                    self.gemini_api_key.get_secret_value(),
                ),
                "openai": (
                    self.openai_enabled,
                    self.openai_model,
                    self.openai_api_key.get_secret_value(),
                ),
                "ollama": (self.ollama_enabled, self.ollama_model, "local"),
            }
            if (
                not providers[self.primary_llm_provider][0]
                or self.primary_llm_provider not in self.allowed_llm_providers
            ):
                raise ValueError("Primary provider unavailable in configuration")
            for provider, (enabled, model, key) in providers.items():
                if enabled and (
                    not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}", model)
                    or ".." in model
                    or not key
                    or key.lower().startswith(("placeholder", "change-me"))
                ):
                    raise ValueError("Invalid provider configuration")
                if enabled and provider not in self.allowed_llm_providers:
                    raise ValueError("Enabled provider is not allowlisted")
            url = urlsplit(self.ollama_base_url)
            if self.ollama_enabled and (
                url.scheme != "http"
                or url.hostname not in {"localhost", "127.0.0.1", "::1"}
                or url.username
                or url.password
                or url.path not in {"", "/"}
                or url.query
                or url.fragment
            ):
                raise ValueError("Invalid local provider origin")
        return self

    @property
    def docs_active(self) -> bool:
        return self.docs_enabled if self.docs_enabled is not None else self.app_env != "production"
