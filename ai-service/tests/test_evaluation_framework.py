import json
import subprocess
import sys
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from evaluation.cost import Price, estimate_cost
from evaluation.models import Dataset
from evaluation.regression import compare
from evaluation.runner import load_dataset, run


def manifest(tmp_path, *, origin="SYNTHETIC", mode="MOCK"):
    (tmp_path / "ref.txt").write_text("total 100", encoding="utf-8")
    (tmp_path / "pred.txt").write_text("total 200", encoding="utf-8")
    value = {
        "dataset_id": "synthetic-v1",
        "dataset_version": "1",
        "module": "OCR",
        "data_origin": origin,
        "license_or_permission": "synthetic test",
        "consent_confirmed": True,
        "prediction_mode": mode,
        "sample_count": 1,
        "samples": [
            {
                "sample_id": "one",
                "reference_text_path": "ref.txt",
                "prediction_text_path": "pred.txt",
                "category": "BUSINESS_INVOICE",
                "predicted_category": "BUSINESS_INVOICE",
                "latency_ms": 20.0,
            }
        ],
    }
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(value), encoding="utf-8")
    return path, value


def test_offline_ocr_report_has_real_denominators_and_no_source_text(tmp_path):
    path, _ = manifest(tmp_path)
    report = run("OCR", "MOCK", path)[0]
    assert report.status == "PARTIAL" and report.sample_count == 1
    assert report.metrics["wer"].value == 0.5
    assert report.metrics["wer"].numerator == 1 and report.metrics["wer"].denominator == 2
    assert report.metrics["classification_accuracy"].value == 1.0
    assert (
        "total 100" not in report.model_dump_json() and "total 200" not in report.model_dump_json()
    )
    old_dataset = report.dataset_sha256
    old_prediction = report.prediction_sha256
    (tmp_path / "pred.txt").write_text("changed", encoding="utf-8")
    changed = run("OCR", "MOCK", path)[0]
    assert changed.dataset_sha256 == old_dataset
    assert changed.prediction_sha256 != old_prediction
    (tmp_path / "ref.txt").write_text("new reference", encoding="utf-8")
    assert run("OCR", "MOCK", path)[0].dataset_sha256 != old_dataset


def test_missing_and_incompatible_modes_are_not_scored(tmp_path):
    assert all(
        r.status == "NOT_EVALUATED" and r.sample_count == 0 for r in run("ALL", "MOCK", None)
    )
    path, _ = manifest(tmp_path, mode="OFFLINE_REAL")
    assert run("OCR", "MOCK", path)[0].status == "BLOCKED"


def test_duplicate_ids_bad_categories_and_path_traversal_rejected(tmp_path):
    path, data = manifest(tmp_path)
    data["samples"].append(dict(data["samples"][0]))
    data["sample_count"] = 2
    with pytest.raises(ValidationError):
        Dataset.model_validate(data)
    data["samples"] = data["samples"][:1]
    data["sample_count"] = 1
    data["samples"][0]["category"] = "=DANGEROUS()"
    with pytest.raises(ValidationError):
        Dataset.model_validate(data)
    data["samples"][0]["category"] = "BUSINESS_INVOICE"
    data["samples"][0]["reference_text_path"] = "../secret.txt"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(ValueError):
        load_dataset(path, False)


def test_consented_dataset_requires_explicit_opt_in(tmp_path):
    path, _ = manifest(tmp_path, origin="CONSENTED")
    with pytest.raises(ValueError):
        load_dataset(path, False)
    assert load_dataset(path, True)[0].data_origin == "CONSENTED"


def test_cost_estimation_handles_unknown_and_cached_usage_exactly():
    pricing = Price("groq", "test", "v1", Decimal("2.50"), Decimal("10"), Decimal("0.50"))
    assert estimate_cost(None, input_tokens=100, output_tokens=20) is None
    assert estimate_cost(pricing, input_tokens=100, output_tokens=20) is None
    assert estimate_cost(
        pricing, input_tokens=100, output_tokens=20, cached_input_tokens=40
    ) == Decimal("0.00037")
    with pytest.raises(ValueError):
        estimate_cost(pricing, input_tokens=1, output_tokens=0, cached_input_tokens=2)
    with pytest.raises(ValueError):
        Price("provider", "model", "v", Decimal("NaN"), Decimal("1"))


def test_regression_requires_approved_compatible_baseline(tmp_path):
    path, _ = manifest(tmp_path)
    baseline = run("OCR", "MOCK", path)[0]
    candidate = baseline.model_copy(deep=True)
    candidate.metrics["wer"].value = 0.8
    assert (
        compare(
            baseline,
            candidate,
            metric="wer",
            direction="LOWER",
            allowed_degradation=0.1,
            min_samples=1,
            baseline_approved=True,
        ).status
        == "FAILED"
    )
    assert (
        compare(
            baseline,
            candidate,
            metric="wer",
            direction="LOWER",
            allowed_degradation=0.1,
            min_samples=1,
            baseline_approved=False,
        ).status
        == "BLOCKED"
    )
    assert (
        compare(
            baseline,
            candidate,
            metric="wer",
            direction="LOWER",
            allowed_degradation=0.1,
            min_samples=2,
            baseline_approved=True,
        ).status
        == "INSUFFICIENT_DATA"
    )
    candidate.dataset_sha256 = "0" * 64
    assert (
        compare(
            baseline,
            candidate,
            metric="wer",
            direction="LOWER",
            allowed_degradation=0.1,
            min_samples=1,
            baseline_approved=True,
        ).status
        == "BLOCKED"
    )


def test_cli_default_reports_not_evaluated_without_creating_files():
    root = Path(__file__).resolve().parents[1]
    result = subprocess.run(
        [sys.executable, "scripts/run_evaluation.py", "--module", "all", "--mode", "mock"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 2
    data = json.loads(result.stdout)
    assert len(data["reports"]) == 10
    assert all(report["status"] == "NOT_EVALUATED" for report in data["reports"])


def test_report_exports_escape_untrusted_metric_names(tmp_path):
    from scripts.generate_evaluation_report import safe_csv

    path, _ = manifest(tmp_path)
    report = run("OCR", "MOCK", path)[0].model_dump(mode="json")
    report["metrics"]["=HYPERLINK(1)"] = report["metrics"]["wer"]
    report["metrics"]["<script>alert(1)</script>"] = report["metrics"]["wer"]
    input_file = tmp_path / "result.json"
    input_file.write_text(json.dumps({"reports": [report]}), encoding="utf-8")
    output_csv, output_md, output_html = (
        tmp_path / "out.csv",
        tmp_path / "out.md",
        tmp_path / "out.html",
    )
    root = Path(__file__).resolve().parents[1]
    result = subprocess.run(
        [
            sys.executable,
            "scripts/generate_evaluation_report.py",
            "--input",
            str(input_file),
            "--csv",
            str(output_csv),
            "--markdown",
            str(output_md),
            "--html",
            str(output_html),
        ],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0
    assert "'=HYPERLINK(1)" in output_csv.read_text(encoding="utf-8")
    assert "<script>" not in output_html.read_text(encoding="utf-8")
    assert "&lt;script&gt;" in output_html.read_text(encoding="utf-8")
    assert safe_csv("\tvalue").startswith("'")


def test_regression_cli_never_implicitly_approves_baselines(tmp_path):
    path, _ = manifest(tmp_path)
    report = run("OCR", "MOCK", path)[0].model_dump(mode="json")
    result_file = tmp_path / "result.json"
    result_file.write_text(json.dumps({"reports": [report]}), encoding="utf-8")
    root = Path(__file__).resolve().parents[1]
    command = [
        sys.executable,
        "scripts/compare_baselines.py",
        "--baseline",
        str(result_file),
        "--candidate",
        str(result_file),
        "--module",
        "ocr",
        "--metric",
        "wer",
        "--direction",
        "LOWER",
        "--allowed-degradation",
        "0",
        "--min-samples",
        "1",
    ]
    unapproved = subprocess.run(command, cwd=root, capture_output=True, text=True, check=False)
    assert unapproved.returncode == 2 and json.loads(unapproved.stdout)["status"] == "BLOCKED"
    approved = subprocess.run(
        [*command, "--baseline-approved"], cwd=root, capture_output=True, text=True, check=False
    )
    assert approved.returncode == 0 and json.loads(approved.stdout)["status"] == "PASSED"


def test_regression_compares_new_predictions_against_same_reference(tmp_path):
    path, _ = manifest(tmp_path)
    baseline = run("OCR", "MOCK", path)[0]
    (tmp_path / "pred.txt").write_text("total 100", encoding="utf-8")
    candidate = run("OCR", "MOCK", path)[0]
    assert baseline.dataset_sha256 == candidate.dataset_sha256
    assert baseline.prediction_sha256 != candidate.prediction_sha256
    comparison = compare(
        baseline,
        candidate,
        metric="wer",
        direction="LOWER",
        allowed_degradation=0.0,
        min_samples=1,
        baseline_approved=True,
    )
    assert comparison.status == "PASSED"


def test_mock_dataset_cannot_claim_a_real_provider(tmp_path):
    _, value = manifest(tmp_path)
    value["model_provider"] = "GROQ"
    with pytest.raises(ValidationError):
        Dataset.model_validate(value)


def test_real_model_regression_requires_version_metadata(tmp_path):
    path, _ = manifest(tmp_path, mode="OFFLINE_REAL")
    report = run("OCR", "OFFLINE_REAL", path)[0]
    result = compare(
        report,
        report,
        metric="wer",
        direction="LOWER",
        allowed_degradation=0,
        min_samples=1,
        baseline_approved=True,
    )
    assert result.status == "BLOCKED" and "metadata" in result.reason
