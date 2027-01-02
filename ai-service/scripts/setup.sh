#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -x .venv/bin/python ]; then "${AI_PYTHON:-python3.12}" -m venv .venv; fi
.venv/bin/python -m pip install -r requirements.lock
if [ ! -e .env ]; then cp .env.example .env; fi
