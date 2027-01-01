# Frontend Interview Guide

## 25 Interview Questions

1. **Why Next.js?** App Router provides routing, server/client boundaries, loading states and production build tooling.
2. **Why is this not a generic chatbot?** It connects conversation to facts, evidence, regulation, revisions and human review.
3. **Why separate demo and live mode?** Demo fixtures must evolve without sending fictional mutations to a real backend.
4. **Why TanStack Query?** It provides cache isolation, request deduplication, loading/error state and targeted invalidation.
5. **How are query keys scoped?** Case IDs and data modes should be included so live and demo data cannot cross-contaminate.
6. **Why React Hook Form and Zod?** Hook Form minimizes controlled-form overhead; Zod provides reusable typed validation.
7. **How are server and client components used?** Static route shells can be server components while workspaces and stateful interactions use client components.
8. **How does candidate fact confirmation work?** A candidate is proposed separately and never overwrites confirmed data until an acknowledged mutation succeeds.
9. **How are revision conflicts handled?** A 409 must stop mutation, refresh current state and ask the owner to reconfirm the proposed edit.
10. **Why are idempotency keys needed?** They prevent an unsafe mutation from being applied twice after retries.
11. **How are HTTP errors normalized?** Status, stable code, message, request ID and field errors remain available while raw server details stay hidden.
12. **How does MediaRecorder work?** It requests microphone permission, records supported MIME audio and stops tracks when complete or unmounted.
13. **How are object URLs handled?** Temporary preview URLs must be revoked after use or unmount.
14. **Why provide text fallback?** The complete workflow must remain usable when recording permission or transcription is unavailable.
15. **How is PDF viewing handled?** PDF.js belongs in a lazy-loaded, worker-configured document-view feature.
16. **How are evidence states separated from extraction?** Extraction is not authenticity or acceptance; evidence has separate pending, accepted and rejected states.
17. **Why must Site 1 evidence not satisfy Site 2?** Evidence mappings include site identity and requirement identity to prevent cross-site substitution.
18. **How does the Regulatory Digital Twin stay accurate?** It compares snapshots and only shows live regulatory changes supplied by the backend.
19. **Why is draft invalidation prominent?** A prior revision's artifact may not authorize or represent the current case state.
20. **How should readiness be interpreted?** Readiness is an authoritative backend result; demo or unavailable states never mean ready.
21. **How is authentication protected?** The browser uses the documented cookie session protocol and never stores secret credentials locally.
22. **Why is CSRF important?** Cookie-authenticated state-changing requests require a server-issued protocol to prevent cross-site mutations.
23. **How is localization implemented?** UI copy is localized while structured enum values and identifiers remain unchanged.
24. **How is accessibility enforced?** Semantic controls, focus states, status announcements, reduced motion and keyboard workflows are required.
25. **How is live integration kept honest?** Live failed requests remain failures, and unsupported features show capability explanations instead of demo success.
