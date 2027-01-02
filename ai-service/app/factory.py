from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException

from app.api.internal import router as internal_router
from app.api.routes.health import router
from app.core.config import Settings
from app.core.exceptions import (
    AppError,
    app_error_handler,
    http_error_handler,
    validation_error_handler,
)
from app.lifespan import make_lifespan
from app.middleware.request_id import RequestMiddleware
from app.observability.metrics import Metrics
from app.observability.middleware import MetricsMiddleware
from app.observability.routes import router as metrics_router


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings or Settings()
    docs = config.docs_active
    app = FastAPI(
        title=config.app_name,
        version=config.app_version,
        description="Private AI processing service for multilingual MSME application preparation.",
        docs_url="/docs" if docs else None,
        redoc_url="/redoc" if docs else None,
        openapi_url="/openapi.json" if docs else None,
        lifespan=make_lifespan(config),
        debug=False,
    )
    app.state.settings = config
    app.state.ready = False
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(HTTPException, http_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_middleware(RequestMiddleware, settings=config)
    if config.metrics_enabled:
        app.state.metrics = Metrics()
        app.add_middleware(MetricsMiddleware, metrics=app.state.metrics)
        app.include_router(metrics_router)
    app.include_router(router)
    if config.internal_api_enabled:
        app.include_router(internal_router)
    return app
