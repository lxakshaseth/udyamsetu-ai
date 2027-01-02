"""Compare saved aggregate reports; this command never approves a baseline."""

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from evaluation.models import EvaluationReport  # noqa: E402
from evaluation.regression import compare  # noqa: E402


def read_report(path: Path, module: str) -> EvaluationReport:
    with path.open("rb") as stream:
        content = stream.read(1_000_001)
    if len(content) > 1_000_000:
        raise ValueError("Report exceeds size limit")
    parsed = json.loads(content)
    if not isinstance(parsed, dict) or not isinstance(parsed.get("reports"), list):
        raise ValueError("Invalid report")
    reports = [EvaluationReport.model_validate(item) for item in parsed["reports"]]
    matches = [report for report in reports if report.module == module]
    if len(matches) != 1:
        raise ValueError("Report module missing or duplicated")
    return matches[0]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--module", required=True)
    parser.add_argument("--metric", required=True)
    parser.add_argument("--direction", choices=["HIGHER", "LOWER"], required=True)
    parser.add_argument("--allowed-degradation", type=float, required=True)
    parser.add_argument("--min-samples", type=int, required=True)
    parser.add_argument("--baseline-approved", action="store_true")
    args = parser.parse_args()
    try:
        result = compare(
            read_report(args.baseline, args.module.upper()),
            read_report(args.candidate, args.module.upper()),
            metric=args.metric,
            direction=args.direction,
            allowed_degradation=args.allowed_degradation,
            min_samples=args.min_samples,
            baseline_approved=args.baseline_approved,
        )
        print(json.dumps(asdict(result), ensure_ascii=True))
        return 0 if result.status == "PASSED" else 1 if result.status == "FAILED" else 2
    except (OSError, ValueError, KeyError, TypeError):
        print("Comparison failed: invalid or unavailable report.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
