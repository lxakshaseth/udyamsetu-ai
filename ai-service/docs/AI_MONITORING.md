# AI service monitoring: implemented subset

Metrics are disabled by default. Enable `METRICS_ENABLED=true` and provide a separate `METRICS_AUTH_TOKEN` of at least 32 printable ASCII characters through a secret manager. The monitoring token must differ from both AI-service credentials. Production settings also reject trivial repeated or placeholder tokens. `GET /metrics` requires `Authorization: Bearer <monitoring-token>` and is excluded from the public OpenAPI document. Protect the listener with private networking and TLS; bearer authentication alone is not a network boundary. Scrapes are excluded from request metrics.

The per-application registry exposes `ai_http_requests_total`, `ai_http_request_errors_total`, `ai_http_request_duration_seconds`, and `ai_http_requests_in_progress`. Route and method labels are allowlisted; unmatched paths become `other`, and query strings, IDs, headers and text are never labels. LLM orchestration also records `ai_provider_requests_total`, `ai_provider_request_duration_seconds`, `ai_provider_fallback_total`, `ai_input_tokens_total`, and `ai_output_tokens_total` for actual adapter attempts and provider-reported usage. Provider labels are restricted to four known providers or `other`; model names are not labels. Missing usage is not converted to zero. Request-deadline cancellation is counted as `cancelled`, not a provider timeout. These provider counters do not cover ASR, TTS or document workers. No live costs are exported.

Each application process has its own in-memory registry. Multiple workers or replicas need deployment-specific scraping and aggregation; a load-balanced single endpoint does not automatically aggregate workers. Counters reset on process restart. No OpenTelemetry exporter, resource monitor, external notifications or production alert routing has been installed.

`monitoring/prometheus/prometheus.example.yml` is an HTTPS/private-network template using a credential file, not a ready-to-deploy target. Replace the illustrative hostname and mount the secret before using it. `monitoring/prometheus/alert_rules.yml` contains HTTP and provider alerts. The Grafana JSON contains four actual query panels; select a Prometheus datasource on import. `promtool` 3.16.0 validated the example configuration and both alert rules, and a real Prometheus 3.16.0 process scraped a local AI service using a synthetic credential. Grafana and the example HTTPS production target were not run or validated. See [Prometheus authentication configuration](https://prometheus.io/docs/prometheus/latest/configuration/configuration/) and [Grafana dashboard JSON](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/view-dashboard-json-model/).

PowerShell example after supplying the token securely:

```powershell
$env:METRICS_ENABLED = 'true'
# Set METRICS_AUTH_TOKEN using your secret manager.
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
# In another authorized shell with the same token:
$headers = @{ Authorization = "Bearer $env:METRICS_AUTH_TOKEN" }
Invoke-WebRequest -Uri http://127.0.0.1:8000/metrics -Headers $headers
```
