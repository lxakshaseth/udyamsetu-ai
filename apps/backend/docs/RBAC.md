# Role and case access

Authentication and role guards are globally registered. The current owner scope permits access to the owner's non-deleted case; private document and case queries independently apply that scope. Reviewer case access is disabled until issue-specific assignment scope and relevance are implemented. A case-level assignment does not grant access to case snapshots, history, conversations, jobs, evidence or documents. Rule maintainers cannot access private cases. Roles and account status come from local user records after token verification.

Session issuance and a complete CSRF protocol are not implemented. These guards and scopes need authenticated end-to-end and production security review before deployment.
