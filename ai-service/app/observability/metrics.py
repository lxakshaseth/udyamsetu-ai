"""One bounded-label Prometheus registry per application instance."""

from prometheus_client import CollectorRegistry, Counter, Gauge, Histogram


class Metrics:
    def __init__(self) -> None:
        self.registry = CollectorRegistry(auto_describe=True)
        self.requests = Counter(
            "ai_http_requests_total",
            "HTTP requests",
            ("route", "method", "status_class"),
            registry=self.registry,
        )
        self.errors = Counter(
            "ai_http_request_errors_total",
            "HTTP 4xx and 5xx responses",
            ("route", "method", "status_class"),
            registry=self.registry,
        )
        self.duration = Histogram(
            "ai_http_request_duration_seconds",
            "HTTP request duration",
            ("route", "method"),
            registry=self.registry,
        )
        self.active = Gauge(
            "ai_http_requests_in_progress", "Active HTTP requests", registry=self.registry
        )

        self.provider_requests = Counter(
            "ai_provider_requests_total",
            "Actual provider invocation attempts",
            ("provider", "result"),
            registry=self.registry,
        )
        self.provider_duration = Histogram(
            "ai_provider_request_duration_seconds",
            "Provider invocation duration",
            ("provider",),
            registry=self.registry,
        )
        self.provider_fallbacks = Counter(
            "ai_provider_fallback_total",
            "Authorized provider fallback transitions",
            ("provider",),
            registry=self.registry,
        )
        self.input_tokens = Counter(
            "ai_input_tokens_total",
            "Provider-reported input tokens",
            ("provider",),
            registry=self.registry,
        )
        self.output_tokens = Counter(
            "ai_output_tokens_total",
            "Provider-reported output tokens",
            ("provider",),
            registry=self.registry,
        )
