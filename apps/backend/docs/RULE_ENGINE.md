# Rule engine: preview foundation

A bounded typed predicate interpreter supports all, any, not, comparisons, membership and explicit existence checks with three-valued logic. It never executes rule strings. Missing and conflicting fields produce UNKNOWN; known-absent fields may be supplied explicitly to existence checks. Decimal INR comparisons use exact integer scaling and require the same financial period. Unknown fields and operators are rejected and tree depth and node count are bounded.

The separate training preview engine loads synthetic JSON rules, evaluates route predicates, simple requirement effects and site-scoped evidence provided by the caller, and always labels its output PREVIEW, training and non-official. It is not registered as an authoritative case evaluation service. Inputs and source references are not verified against database records. Do not use preview results to authorize drafts or represent government determinations.

Reviewed publication, source/citation verification, persisted evaluation generations, worker execution, transactional integration, full exception logic, conditional applicability and production readiness are not implemented.

A local synthetic microbenchmark (`npm run benchmark:rules`, 100 iterations after warm-up) measured mean preview evaluation times of 0.109 ms for 10 rules, 0.096 ms for 50, 0.112 ms for 100, and 0.410 ms for 500. These are illustrative measurements on this local environment, include validation, and are not production latency or database benchmarks.
