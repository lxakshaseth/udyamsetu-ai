import logging

import structlog

from app.core.config import Settings


def configure_logging(settings: Settings) -> None:
    # HTTP client logs can contain signed URLs and must never be emitted.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    logging.basicConfig(level=getattr(logging, settings.log_level), format="%(message)s")
    renderer = (
        structlog.processors.JSONRenderer()
        if settings.app_env == "production" or settings.log_format == "json"
        else structlog.dev.ConsoleRenderer(colors=False)
    )
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            structlog.stdlib.add_log_level,
            renderer,
        ],
        wrapper_class=structlog.make_filtering_bound_logger(getattr(logging, settings.log_level)),
        logger_factory=structlog.PrintLoggerFactory(),
    )
