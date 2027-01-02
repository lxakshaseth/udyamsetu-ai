# Development and testing

Use Python 3.12 and the local `.venv`. On Windows run `powershell -File scripts/setup.ps1`, `powershell -File scripts/test.ps1`, and `powershell -File scripts/run-dev.ps1`. If `py -3.12` is unavailable, set `AI_PYTHON` to an existing Python 3.12 executable before setup. On Linux run `sh scripts/setup.sh`, `sh scripts/test.sh`, and `sh scripts/run-dev.sh`; set `AI_PYTHON` if necessary. Setup does not overwrite `.env`.

Run `.venv/Scripts/python.exe -m ruff check .`, `.venv/Scripts/python.exe -m ruff format --check .`, `.venv/Scripts/python.exe -m mypy app`, and `.venv/Scripts/python.exe -m pytest --cov=app --cov-report=term-missing` on Windows; replace the Python path with `.venv/bin/python` on Linux. Tests use synthetic in-memory requests and do not contact providers or databases. Starlette currently warns that its TestClient HTTPX transport is deprecated; this is a test tooling warning, not a successful httpx2 migration.
