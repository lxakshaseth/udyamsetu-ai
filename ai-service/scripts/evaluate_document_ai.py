"""Evaluate existing labelled document predictions without running models or logging text.

Manifest JSONL rows have reference_text_path, prediction_text_path, category,
predicted_category and latency_ms. Reports contain aggregates only.
"""

import argparse
import csv
import json
import math
import statistics
from collections.abc import Callable
from pathlib import Path
from typing import Any


def distance(left: list[str], right: list[str]) -> int:
    previous = list(range(len(right) + 1))
    for i, first in enumerate(left, 1):
        current = [i]
        for j, second in enumerate(right, 1):
            current.append(
                min(current[-1] + 1, previous[j] + 1, previous[j - 1] + (first != second))
            )
        previous = current
    return previous[-1]


def evaluate(
    rows: list[dict[str, Any]], root: Path, *, load_text: Callable[[Path], str] | None = None
) -> dict[str, Any]:
    if not rows:
        raise ValueError("The manifest contains no evaluation rows")

    def safe_read(path: Path) -> str:
        resolved = path.resolve(strict=True)
        if not resolved.is_relative_to(root.resolve()) or not resolved.is_file():
            raise ValueError("Invalid dataset reference")
        if resolved.stat().st_size > 100_000:
            raise ValueError("Dataset sample exceeds size limit")
        return resolved.read_text(encoding="utf-8")

    reader = load_text or safe_read
    words = word_edits = characters = character_edits = correct = 0
    latencies: list[float] = []
    by_category: dict[str, dict[str, int]] = {}
    for row in rows:
        reference = reader(root / row["reference_text_path"])
        predicted = reader(root / row["prediction_text_path"])
        # Whitespace normalization is explicit; numbers, punctuation and case are preserved.
        ref = " ".join(reference.split())
        pred = " ".join(predicted.split())
        if len(ref) * len(pred) > 2_000_000:
            raise ValueError("Dataset sample exceeds comparison limit")
        ref_words, pred_words = ref.split(), pred.split()
        words += len(ref_words)
        characters += len(ref)
        word_edits += distance(ref_words, pred_words)
        character_edits += distance(list(ref), list(pred))
        category = str(row["category"])
        allowed = {
            "UDYAM_CERTIFICATE",
            "GST_CERTIFICATE",
            "PAN_CARD",
            "AADHAAR_CARD",
            "BANK_STATEMENT",
            "BUSINESS_INVOICE",
            "ELECTRICITY_BILL",
            "ITR_DOCUMENT",
            "SHOP_ACT_CERTIFICATE",
            "FINANCIAL_STATEMENT",
            "OTHER",
            "UNKNOWN",
        }
        if category not in allowed or row["predicted_category"] not in allowed:
            raise ValueError("Unsupported document category")
        matched = category == row["predicted_category"]
        correct += matched
        counts = by_category.setdefault(category, {"count": 0, "correct": 0})
        counts["count"] += 1
        counts["correct"] += matched
        raw_latency = row.get("latency_ms")
        if raw_latency is not None:
            latency = float(raw_latency)
            if not math.isfinite(latency) or latency < 0:
                raise ValueError("Invalid latency")
            latencies.append(latency)
    ordered = sorted(latencies)
    return {
        "sample_count": len(rows),
        "word_errors": word_edits,
        "reference_words": words,
        "character_errors": character_edits,
        "reference_characters": characters,
        "classification_correct": correct,
        "wer": word_edits / words if words else None,
        "cer": character_edits / characters if characters else None,
        "classification_accuracy": correct / len(rows),
        "latency_samples": len(latencies),
        "average_latency_ms": statistics.fmean(latencies) if latencies else None,
        "p95_latency_ms": ordered[math.ceil(len(ordered) * 0.95) - 1] if ordered else None,
        "categories": by_category,
        "unavailable_metrics": [
            "field_accuracy",
            "critical_numeric_accuracy",
            "evidence_accuracy",
            "pii_masking_failure_rate",
            "failure_rate",
            "manual_review_rate",
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--json-output", type=Path, required=True)
    parser.add_argument("--csv-output", type=Path, required=True)
    args = parser.parse_args()
    rows = [
        json.loads(line)
        for line in args.manifest.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    report = evaluate(rows, args.manifest.parent)
    args.json_output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    with args.csv_output.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["category", "count", "correct", "accuracy"])
        for category, counts in sorted(report["categories"].items()):
            writer.writerow(
                [category, counts["count"], counts["correct"], counts["correct"] / counts["count"]]
            )


if __name__ == "__main__":
    main()
