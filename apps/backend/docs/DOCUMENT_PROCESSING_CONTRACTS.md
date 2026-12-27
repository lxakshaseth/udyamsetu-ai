# Document processing contracts: preliminary

`src/modules/documents/contracts/document-contract.ts` defines a strict request and response schema and checks correlation, bounds, page identity, normalized regions, allowed fields, exact source quotes and a character budget. It rejects unknown top-level fields, including decision fields. It does not establish document authenticity, confirm facts, validate field-specific types/units, or perform OCR. A disabled adapter always rejects; no HTTP call is made. The contract requires security review and provider integration tests before use.
