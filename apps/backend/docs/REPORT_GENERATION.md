# Report generation: incomplete foundation

`GET /v1/cases/:caseId/pack` is authenticated and uses the existing owner-scoped decision availability service. It returns the current revision and PENDING or UNAVAILABLE, with no decision, no exports, and draft permission false. Reviewer access is not implemented. Authentication and session issuance are incomplete; no authenticated end-to-end test has been performed.

No real export generation or download endpoint exists. No export records, jobs, storage objects, migrations, QR references, hashes, or audit events are created by this work. Existing saved evaluations are not authoritative or sufficiently verified to underpin reports. Private storage, draft authorization, worker leases, CSRF, revision freshness checks, and safe deletion remain prerequisites.

## Fictional offline samples

Run from `apps/backend` on a machine with a locally installed Chrome or Chromium:

```powershell
$env:CHROMIUM_EXECUTABLE_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'
npm run reports:sample
```

The script creates a new directory under ignored `output/reports/`, prints its path, and writes English, Hindi and Marathi HTML, JSON and PDF illustrations based exclusively on hard-coded fictional data. It accepts no case data. A local browser profile is created temporarily. The sample HTML has a restrictive CSP and no external resources. PDF generation uses the local browser, not an external rendering service. Font selection uses system fonts; fonts are not bundled or verified across platforms. Chrome/Chromium is not installed by this project. The illustrative single-page labels are not a production watermark system. Do not adapt this sample renderer for private data: browser isolation, resource enforcement, production templates, verified fonts, limits and lifecycle handling remain unimplemented.

On this Windows machine, each of the three resulting PDFs was rendered to a PNG and visually inspected. The labels and Devanagari text were visible, but no full linguistic, font portability, multipage, or accessibility review was performed. `npm run test:reports` tests sample content; it does not establish PDF security or production readiness.
