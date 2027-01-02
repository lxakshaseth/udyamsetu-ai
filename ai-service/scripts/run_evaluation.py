"""Offline scorecard for precomputed results; never contacts a provider."""

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import cast
from uuid import uuid4

# Support direct invocation without requiring an editable install.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from evaluation.models import Mode  # noqa: E402
from evaluation.runner import MODULES, run  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--module", choices=["all", *(m.lower() for m in MODULES)], default="all")
    parser.add_argument(
        "--mode", choices=["mock", "offline-real", "authorized-remote", "human"], default="mock"
    )
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--allow-consented", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    mode = cast(Mode, args.mode.upper().replace("-", "_"))
    try:
        start = datetime.now(UTC)
        reports = run(args.module.upper(), mode, args.manifest, args.allow_consented)
        output = {
            "runId": str(uuid4()),
            "startedAt": start.isoformat(),
            "completedAt": datetime.now(UTC).isoformat(),
            "method": "PRECOMPUTED_PREDICTIONS",
            "reports": [r.model_dump() for r in reports],
        }
        rendered = json.dumps(output, indent=2, ensure_ascii=True) + "\n"
        if args.output:
            args.output.write_text(rendered, encoding="utf-8")
        else:
            print(rendered, end="")
        return (
            0
            if any(r.status == "PARTIAL" for r in reports)
            and not any(r.status == "BLOCKED" for r in reports)
            else 2
        )
    except (ValueError, OSError, KeyError, UnicodeError):
        print("Evaluation failed: invalid, unavailable, or unauthorized dataset.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
