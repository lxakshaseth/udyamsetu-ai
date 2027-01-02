"""Render validated aggregate evaluation reports without source data."""

import argparse
import csv
import html
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluation.models import EvaluationReport  # noqa: E402


def safe_csv(value: object) -> str:
    text = str(value)
    dangerous = text.startswith(("\t", "\r", "\n")) or text.lstrip().startswith(
        ("=", "+", "-", "@")
    )
    return "'" + text if dangerous else text


def rows_from_report(path: Path) -> list[list[str]]:
    with path.open("rb") as stream:
        content = stream.read(1_000_001)
    if len(content) > 1_000_000:
        raise ValueError("Report exceeds limit")
    parsed = json.loads(content)
    if (
        not isinstance(parsed, dict)
        or not isinstance(parsed.get("reports"), list)
        or len(parsed["reports"]) > 10
    ):
        raise ValueError("Invalid report")
    rows = []
    for item in parsed["reports"]:
        report = EvaluationReport.model_validate(item)
        if report.metrics:
            for name, metric in sorted(report.metrics.items()):
                rows.append(
                    [
                        report.module,
                        report.status,
                        report.mode,
                        str(report.sample_count),
                        name,
                        "NOT_EVALUATED" if metric.value is None else str(metric.value),
                        metric.unit,
                    ]
                )
        else:
            rows.append(
                [
                    report.module,
                    report.status,
                    report.mode,
                    str(report.sample_count),
                    "NOT_EVALUATED",
                    "NOT_EVALUATED",
                    "",
                ]
            )
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--csv", type=Path, required=True)
    parser.add_argument("--markdown", type=Path, required=True)
    parser.add_argument("--html", type=Path, required=True)
    args = parser.parse_args()
    try:
        rows = rows_from_report(args.input)
        headers = ["Module", "Status", "Mode", "Samples", "Metric", "Value", "Unit"]
        with args.csv.open("w", encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(headers)
            writer.writerows([[safe_csv(cell) for cell in row] for row in rows])
        markdown = [
            "# Evaluation scorecard",
            "",
            "| " + " | ".join(headers) + " |",
            "| " + " | ".join("---" for _ in headers) + " |",
        ]
        for row in rows:
            markdown.append(
                "| "
                + " | ".join(
                    html.escape(cell).replace("|", "\\|").replace("\n", " ") for cell in row
                )
                + " |"
            )
        args.markdown.write_text("\n".join(markdown) + "\n", encoding="utf-8")
        head = "".join(f"<th>{html.escape(cell)}</th>" for cell in headers)
        body = "".join(
            "<tr>" + "".join(f"<td>{html.escape(cell)}</td>" for cell in row) + "</tr>"
            for row in rows
        )
        args.html.write_text(
            '<!doctype html><html><head><meta charset="utf-8">'
            "<title>Evaluation scorecard</title></head><body>"
            "<h1>Evaluation scorecard</h1><table><thead><tr>"
            + head
            + "</tr></thead><tbody>"
            + body
            + "</tbody></table></body></html>\n",
            encoding="utf-8",
        )
        return 0
    except (OSError, ValueError, KeyError, TypeError):
        print("Report generation failed: invalid or unavailable report.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
