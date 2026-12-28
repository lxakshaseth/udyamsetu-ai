# Report generation: incomplete foundation

`GET /v1/cases/:caseId/pack` is authenticated and uses the existing owner-scoped decision availability service. It returns the current revision and PENDING or UNAVAILABLE, with no decision, no exports, and draft permission false. Reviewer access is not implemented. Authentication and session issuance are incomplete; no authenticated end-to-end test has been performed.

No real export generation or download endpoint exists. No export records, jobs, storage objects, migrations, QR references, hashes, or audit events are created by this work. Existing saved evaluations are not authoritative or sufficiently verified to underpin reports. Private storage, draft authorization, worker leases, CSRF, revision freshness checks, and safe deletion remain prerequisites.

## Fictional offline samples

Install the development dependencies and Playwright Chromium from `apps/backend`:

```sh
npm ci
npx playwright install chromium
npm run reports:sample
```

Alternatively, set `CHROMIUM_EXECUTABLE_PATH` to an existing compatible local Chromium or Chrome executable. On Windows PowerShell, for example:

```powershell
$env:CHROMIUM_EXECUTABLE_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'
npm run reports:sample
```

The script creates a new directory under ignored `artifacts/sample-reports/` and prints its path. It writes fixed fictional HTML, JSON and PDF examples for English, Hindi and Marathi readiness illustrations, a decision pack, evidence checklist, mock application layout, unsent clarification note, and revision comparison. They are not saved case evaluations; the mock layout does not authorize or generate an actual draft. The script accepts no case data. It uses Playwright with a sandboxed browser, a separate context for each document, scripts disabled, and request interception that aborts network requests. It waits for local fonts before rendering. The current templates use system fonts and are not verified across platforms; licensed fonts are not yet bundled. These controls have not been security-reviewed for private data.

All eight sample PDFs were generated on Windows with local Chrome, checked with `pdfinfo`, and rendered to images for visual inspection. Each contained one page; the training label and mock-layout watermark were visible, and Devanagari text appeared legible. This is not a full linguistic, font portability, multipage, accessibility, or production watermark review. `npm run test:reports` tests sample content and availability behavior; it does not establish PDF security or production readiness.
