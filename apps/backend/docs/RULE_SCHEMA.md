# Preview rule schema

Synthetic fixtures under `rules/training` use schemaVersion `1.0`, training `true`, an identifier, routeRequired, and a nonempty list of rules. Each rule has an id, source, a single-key JSON predicate and a typed route, requirement or blocker effect. Predicates use all/any/not, eq/neq/gt/gte/lt/lte, in/not_in and exists/not_exists. Logical groups cannot be empty; unknown fields, operators and incompatible operands are rejected. Limits are 10 levels, 100 nodes per predicate and 500 rules per fixture.

Financial operands use `{ "value":"5000000", "unit":"INR", "period":"FY2025-26" }`. This preview schema is not an approved production publication format. String source labels are not proof of reviewed citations. Conditional triggers, arbitrary domain predicates and rule dependencies are not implemented.
