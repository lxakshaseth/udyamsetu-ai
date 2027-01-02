FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TEMP_DIRECTORY=/tmp/udyamsetu-ai

WORKDIR /srv/ai-service
COPY pyproject.toml ./
COPY app ./app
COPY evaluation ./evaluation
RUN pip install --no-cache-dir . \
    && useradd --system --uid 10001 --no-create-home appuser

USER 10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/live', timeout=2)" || exit 1
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
