"""Compare immutable reports only when their datasets and modes match."""

from dataclasses import dataclass
from typing import Literal

from evaluation.models import EvaluationReport


@dataclass(frozen=True)
class RegressionResult:
    status: Literal["PASSED", "FAILED", "BLOCKED", "INSUFFICIENT_DATA"]
    reason: str
    baseline: float | None = None
    candidate: float | None = None
    degradation: float | None = None


def compare(
    baseline: EvaluationReport,
    candidate: EvaluationReport,
    *,
    metric: str,
    direction: Literal["HIGHER", "LOWER"],
    allowed_degradation: float,
    min_samples: int,
    baseline_approved: bool,
) -> RegressionResult:
    import math

    if not baseline_approved:
        return RegressionResult("BLOCKED", "Baseline is not approved.")
    if (
        not math.isfinite(allowed_degradation)
        or allowed_degradation < 0
        or min_samples < 1
        or direction not in {"HIGHER", "LOWER"}
    ):
        raise ValueError("Invalid comparison configuration")
    if (
        baseline.module != candidate.module
        or baseline.mode != candidate.mode
        or not baseline.dataset_sha256
        or baseline.dataset_sha256 != candidate.dataset_sha256
        or baseline.dataset_version != candidate.dataset_version
        or baseline.dataset_id != candidate.dataset_id
    ):
        return RegressionResult("BLOCKED", "Evaluation datasets or modes are incompatible.")
    if baseline.mode in {"OFFLINE_REAL", "AUTHORIZED_REMOTE"} and any(
        not item.model_provider
        or not item.model_alias
        or not item.model_revision
        or not item.processing_version
        for item in (baseline, candidate)
    ):
        return RegressionResult("BLOCKED", "Model or processing version metadata is unavailable.")
    if baseline.status != "PARTIAL" or candidate.status != "PARTIAL":
        return RegressionResult("BLOCKED", "Measurements are unavailable.")
    if baseline.sample_count < min_samples or candidate.sample_count < min_samples:
        return RegressionResult("INSUFFICIENT_DATA", "Insufficient samples.")
    before, after = baseline.metrics.get(metric), candidate.metrics.get(metric)
    if (
        not before
        or not after
        or before.value is None
        or after.value is None
        or before.unit != after.unit
    ):
        return RegressionResult("INSUFFICIENT_DATA", "Comparable metric is unavailable.")
    degradation = (
        before.value - after.value if direction == "HIGHER" else after.value - before.value
    )
    return RegressionResult(
        "FAILED" if degradation > allowed_degradation else "PASSED",
        "Threshold exceeded." if degradation > allowed_degradation else "Within threshold.",
        before.value,
        after.value,
        degradation,
    )
