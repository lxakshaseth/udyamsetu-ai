# Conflict resolution: limited support

The batch path detects unresolved candidates with differing normalized values for the same field and input revision. Confirmation is blocked until the conflicting candidates are explicitly handled, such as confirming one and rejecting the other in the same batch. A changed existing confirmed value requires an explicit CORRECT action with a reason. Dedicated conflict entities, reviewer escalation, clarification actions and cross-period or site-specific conflict handling are not implemented.
