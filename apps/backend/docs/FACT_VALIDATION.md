# Fact field validation

The preliminary versioned `training-v1` registry supports business_name (trimmed string), active_sites and employee_count (safe nonnegative integers), designated_contact (explicit boolean), and annual_turnover (decimal string with required INR, INR_LAKH or INR_CRORE unit and financial-year period). Fields must be enabled by the explicitly configured fictional F1 journey and a reviewed training ruleset. Unsupported fields and arbitrary nested values are rejected. This is data validation, not an eligibility rule.

Turnover conversion uses integer arithmetic and returns a decimal string in INR without binary floating point. The validator accepts unambiguous Indian digit grouping and requires periods such as FY2025-26. Multiple turnover periods in one snapshot are not supported and are rejected rather than merged. Date, enum, address, site-scoped, other financial and structured-field support remains unimplemented.

The original seeded F1 snapshots use legacy camelCase keys such as `activeSites`; the new training registry uses snake_case. Confirmation refuses snapshots containing these aliases until a reviewed migration or compatibility policy exists. It does not silently duplicate or rewrite historical fields.
