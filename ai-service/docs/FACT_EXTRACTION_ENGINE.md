# Fact extraction: conservative deterministic subset

The existing backend AI client permits only `business_name`, `active_sites`, `employee_count`, and `designated_contact`; it rejects nonempty ambiguity, correction and clarification arrays. The underlying fact registry also has annual turnover, but the current AI client and Python request schema do not accept it. The implementation preserves the existing contract instead of adding unsupported fields or representing financial amounts incorrectly.

`FACT_EXTRACTION_ENABLED=false` by default. When explicitly enabled with the internal API, `/internal/facts` and the NestJS-compatible `/v1/facts/extract` use local full-utterance rules, with no LLM or network call. Supported examples are `There are 3 employees`, `मेरे पास १२ कर्मचारी हैं`, `2 active sites`, `Business name: Sample Store`, and explicit presence or absence of a designated contact. Only authorized fields are returned; a field already present in confirmed facts is not returned. Returned values are candidates with original source quotations, never confirmed records.

The rules deliberately abstain on questions, mixed claims, most corrections, uncertain language, unspecified sites, workers and other unsupported wording. Empty results do not mean that facts are false or complete. Correction, conflict and clarification messages cannot be represented by the current backend client and are not reported. The API is not a general NLP or multilingual fact extraction engine: currency, date, financial-period, intent, context resolution, correction detection, evaluation and LLM-assisted extraction remain unimplemented. Do not use this subset as a replacement for human review. The health endpoint reports this partial capability as not fully available.

An external provider requires an explicit authorized request policy and production privacy review; this deterministic path does not call one. AI-04 and AI-05 remain partial. No real-model or labelled-data evaluation has been performed.

From `ai-service` in PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app
```
