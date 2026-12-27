# AI service contracts

`src/modules/conversations/contracts/ai-contracts.ts` contains preliminary strict Zod schemas for ASR and fact extraction. Fact-response validation checks correlation, supported fields, confidence, primitive types and source-quote inclusion, and rejects unknown top-level keys. It does not yet enforce field-specific ranges, units, content safety or all nested response semantics. The disabled adapter never performs network calls. These contracts are not wired to a worker and require review before FastAPI integration.
