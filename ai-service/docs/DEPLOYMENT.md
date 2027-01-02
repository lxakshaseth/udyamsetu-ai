# Deployment and local container preparation

The service is incomplete and is not approved for production use. The Dockerfile is a minimal, non-root base image with only core Python dependencies. It does not install FFmpeg, Tesseract, provider extras or models. Docker build and startup have not been verified because the local Docker engine was unavailable.

From `ai-service`, after starting an authorized Docker engine:

```powershell
docker build -t udyamsetu-ai-service:local .
docker run --rm -p 127.0.0.1:8000:8000 udyamsetu-ai-service:local
```

Check `http://127.0.0.1:8000/health/live` and `/health/ready`. This default does not enable internal processing or monitoring. Never bake secrets into an image. Supply separately managed credentials and explicit capability settings at runtime, keep the service on a private network, and use a reverse proxy with request and connection limits. Container-to-container backend URLs must resolve to the actual service name, not `localhost`. No Compose configuration is provided or verified. See [configuration](CONFIGURATION.md), [monitoring](AI_MONITORING.md), and [readiness](PRODUCTION_READINESS.md).
