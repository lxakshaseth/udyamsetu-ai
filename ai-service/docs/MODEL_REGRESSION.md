# Model regression: implemented subset

`scripts/compare_baselines.py` compares two saved aggregate reports using a caller-selected metric, direction, absolute degradation threshold and minimum sample count. It blocks comparisons for unapproved baselines, different dataset IDs, versions, reference-data checksums or execution modes, and missing metrics. Offline-real and authorized-remote reports also require provider, model alias, model revision and processing-version metadata. Model and prompt metadata are operator attestations; the tool does not verify them or approve baselines.

Dataset identity hashes reference labels and reference content, separately from the prediction checksum, so changed predictions remain comparable. No baseline files are created or approved automatically. The `--baseline-approved` flag is an explicit operator assertion, not an approval system or access control. Keep approved baseline files under your own immutable review process.

```powershell
.\.venv\Scripts\python.exe scripts/compare_baselines.py --baseline baseline.json --candidate candidate.json --module ocr --metric wer --direction LOWER --allowed-degradation 0.02 --min-samples 100 --baseline-approved
```

Exit 0 means the supplied comparison is within its threshold; 1 means degradation exceeds it; 2 means blocked, insufficient or invalid data. A two-sample mock run is not evidence of model quality. This is not a full regression framework: baseline signing, version-policy review, confidence intervals and critical financial, citation and eligibility gates are not implemented.
