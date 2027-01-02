"""Evaluate precomputed OCR predictions only; never runs a model or external provider."""

import hashlib
import json
from functools import partial
from pathlib import Path
from typing import Any, cast

from evaluation.models import Dataset, EvaluationReport, Metric, Mode, Module, Unit
from scripts.evaluate_document_ai import evaluate

MODULES = (
    "ASR",
    "OCR",
    "NLP",
    "CONVERSATION",
    "RETRIEVAL",
    "RANKING",
    "GROUNDING",
    "CITATIONS",
    "TTS",
    "END_TO_END",
)


def load_dataset(path: Path, allow_consented: bool) -> tuple[Dataset, dict[Path, str], str, str]:
    if path.stat().st_size > 1_000_000:
        raise ValueError("Manifest exceeds size limit")
    with path.open("rb") as stream:
        manifest_bytes = stream.read(1_000_001)
    if len(manifest_bytes) > 1_000_000:
        raise ValueError("Manifest exceeds size limit")
    dataset = Dataset.model_validate_json(manifest_bytes)
    if dataset.data_origin == "CONSENTED" and not allow_consented:
        raise ValueError("Consented data requires explicit permission")
    root = path.parent.resolve()
    cache: dict[Path, str] = {}
    binary_cache: dict[Path, bytes] = {}
    total_bytes = 0
    ordered = sorted(dataset.samples, key=lambda sample: sample.sample_id)
    dataset_metadata = {
        "id": dataset.dataset_id,
        "version": dataset.dataset_version,
        "module": dataset.module,
        "origin": dataset.data_origin,
        "labels": [(sample.sample_id, sample.category) for sample in ordered],
    }
    prediction_metadata = [(sample.sample_id, sample.predicted_category) for sample in ordered]
    reference_digest = hashlib.sha256(
        json.dumps(dataset_metadata, sort_keys=True, separators=(",", ":")).encode()
    )
    prediction_digest = hashlib.sha256(
        json.dumps(prediction_metadata, separators=(",", ":")).encode()
    )
    for sample in ordered:
        for raw, digest in (
            (sample.reference_text_path, reference_digest),
            (sample.prediction_text_path, prediction_digest),
        ):
            relative = Path(raw)
            if relative.is_absolute() or ".." in relative.parts:
                raise ValueError("Invalid dataset reference")
            target = (root / relative).resolve(strict=True)
            if (
                not target.is_relative_to(root)
                or not target.is_file()
                or target.stat().st_size > 100_000
            ):
                raise ValueError("Invalid dataset reference")
            if target not in binary_cache:
                with target.open("rb") as stream:
                    data = stream.read(100_001)
                if len(data) > 100_000:
                    raise ValueError("Dataset sample exceeds limit")
                total_bytes += len(data)
                if total_bytes > 10_000_000:
                    raise ValueError("Dataset exceeds size limit")
                cache[target] = data.decode("utf-8")
                binary_cache[target] = data
            data = binary_cache[target]
            digest.update(len(data).to_bytes(8, "big"))
            digest.update(data)
    return dataset, cache, reference_digest.hexdigest(), prediction_digest.hexdigest()


def _cached_text(cache: dict[Path, str], path: Path) -> str:
    return cache[path.resolve(strict=True)]


def run(
    module: str, mode: Mode, manifest: Path | None, allow_consented: bool = False
) -> list[EvaluationReport]:
    modules = MODULES if module == "ALL" else (module,)
    reports: list[EvaluationReport] = []
    for name in modules:
        if name != "OCR" or manifest is None:
            reports.append(
                EvaluationReport(
                    module=cast(Module, name),
                    status="NOT_EVALUATED",
                    mode=mode,
                    sample_count=0,
                    reason="No implemented evaluator and dataset supplied.",
                )
            )
            continue
        dataset, cache, checksum, prediction_checksum = load_dataset(manifest, allow_consented)
        if dataset.prediction_mode != mode:
            reports.append(
                EvaluationReport(
                    module="OCR",
                    status="BLOCKED",
                    mode=mode,
                    sample_count=0,
                    dataset_id=dataset.dataset_id,
                    dataset_version=dataset.dataset_version,
                    dataset_sha256=checksum,
                    prediction_sha256=prediction_checksum,
                    data_origin=dataset.data_origin,
                    model_provider=dataset.model_provider,
                    model_alias=dataset.model_alias,
                    model_revision=dataset.model_revision,
                    prompt_version=dataset.prompt_version,
                    processing_version=dataset.processing_version,
                    reason="Requested mode does not match the dataset prediction mode.",
                )
            )
            continue
        rows: list[dict[str, Any]] = [s.model_dump(exclude={"sample_id"}) for s in dataset.samples]
        score = evaluate(
            rows,
            manifest.parent,
            load_text=partial(_cached_text, cache),
        )

        def metric(
            value: float | None,
            unit: Unit,
            numerator: int | None = None,
            denominator: int | None = None,
            missing_reason: str = "No reference items.",
        ) -> Metric:
            return Metric(
                value=value,
                unit=unit,
                numerator=numerator,
                denominator=denominator,
                reason=missing_reason if value is None else None,
            )

        reports.append(
            EvaluationReport(
                module="OCR",
                status="PARTIAL",
                mode=mode,
                sample_count=dataset.sample_count,
                dataset_id=dataset.dataset_id,
                dataset_version=dataset.dataset_version,
                dataset_sha256=checksum,
                prediction_sha256=prediction_checksum,
                data_origin=dataset.data_origin,
                model_provider=dataset.model_provider,
                model_alias=dataset.model_alias,
                model_revision=dataset.model_revision,
                prompt_version=dataset.prompt_version,
                processing_version=dataset.processing_version,
                metrics={
                    "wer": metric(
                        score["wer"], "ratio", score["word_errors"], score["reference_words"]
                    ),
                    "cer": metric(
                        score["cer"],
                        "ratio",
                        score["character_errors"],
                        score["reference_characters"],
                    ),
                    "classification_accuracy": metric(
                        score["classification_accuracy"],
                        "ratio",
                        score["classification_correct"],
                        score["sample_count"],
                    ),
                    "average_latency_ms": metric(
                        score["average_latency_ms"],
                        "milliseconds",
                        missing_reason="No measured latency supplied.",
                    ),
                    "p95_latency_ms": metric(
                        score["p95_latency_ms"],
                        "milliseconds",
                        missing_reason="No measured latency supplied.",
                    ),
                },
                limitations=[
                    "Predictions and latency are supplied by the dataset; no model is invoked.",
                    "No quality thresholds or field, privacy, or grounding metrics were evaluated.",
                ],
            )
        )
    return reports
