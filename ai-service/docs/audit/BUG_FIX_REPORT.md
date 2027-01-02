# Bug fixes in this audit

| ID | Severity | Root cause and correction | Verification |
| --- | --- | --- | --- |
| AUD-01 | P1 | `app/services/asr/transcription_quality.py` used a trailing regex word boundary after Devanagari combining marks; Hindi/Marathi correction words could be missed. Explicit surrounding word checks now recognize them. | `tests/test_asr_components.py`, targeted suite passed. This is a warning, not a complete correction detector. |
| AUD-02 | P1 | `app/services/response_validation.py` accepted absent source quotes and did not reject duplicate or already-confirmed candidate fields. Validation now rejects those cases. | `tests/contracts/test_internal_contracts.py`, targeted suite passed. Substring presence alone does not prove semantic support. |

Major unresolved implementation gaps, including no grounded generation or retrieval and incomplete financial extraction, are recorded in [module status](MODULE_STATUS.md); they are not presented as fixed.
