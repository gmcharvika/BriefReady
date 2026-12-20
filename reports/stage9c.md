# Stage 9C verification

Local checkpoint on upgrade/briefready-v2 from 866d63f, 20 December 2026.
Main remains at 921f6b7. No dependency, model, experiment or schema changes.

## Behavior and limits

- The Classifier scratchpad is independent of project state and history.
  Navigation retains the text and results in memory. A replacement project
  or reload clears them. Editing invalidates displayed predictions.
- POST /api/classify uses the loaded pipeline directly. Results preserve
  request order and duplicates. Each item receives a single category.
  Category descriptions explain labels, not individual model decisions.
  No calibrated probability is available.
- Limits are 1–50 nonblank single-line strings, 1,000 characters per item,
  12,000 overall and the existing 512 KiB request cap. Hosted access uses
  the shared invitation and quota checks, one reservation per batch.
  Cancelling stops the browser from waiting. The server may finish work
  already in progress.
- Copy and CSV use the visible subset, original line numbers and headings.
  Formula-like values receive a protective apostrophe. CSV quotes fields,
  doubles embedded quotes and uses a UTF-8 BOM. Clipboard tests use an
  in-page stand-in and CSV checks read the downloaded file.
- Browser checks cover keyboard use and horizontal overflow at 820, 390
  and 320 pixels. Narrow screens repeat the predicted category above its
  statement. Full columns remain in a keyboard-scrollable region.
  Local screenshots are in frontend/screenshots/classifier.png and
  frontend/screenshots/classifier-mobile.png. No manual screen reader
  or physical device certification was performed.

## Model evidence

- tests/test_classify.py compared single and batch API predictions to a
  separate joblib load of the production artifact, including duplicate and
  Unicode input. Analysis and clarification were patched to fail if called.
- scripts/lab_comparison.py --check verified the browser fixture against
  saved metrics, split hashes and replacement decisions. Stage 7A verify.py
  checked six saved runs. Stage 7B analyze.main ran with Path.write_text
  intercepted and the generated JSON compared equal to saved analysis.json
  (3 × 2,858 predictions across 15 outer folds). No fitting or test reruns.
- Five project-disjoint validation rounds gave the baseline 33.04% macro
  F1. The strongest candidate reached 34.65% with three wins. The mixed
  alternative reached 33.66% with four wins and losses exceeding three
  points for Performance and Look and Feel. Neither met the two-point
  gain and consistency criteria. The production model remains unchanged.
- Legal recall was 0 of 197 in baseline validation. Two projects supplied
  188 examples. Review Legal and low-support categories manually.
  Historical held-out metrics apply only to the original model.

## Local verification

The first mock-provider browser run was interrupted by a development server
reload during a UI edit. The suite was restarted after editing finished.
Hosted checks use synthetic invitations and simulated quota storage. They
cover 401, 403, 413, 415, 429 and fail-closed 503 responses plus authorized
classification with an active project. No real credentials, live Gemini,
remote services or deployment were used. The encrypted PDF fixture remains
a release checklist item. The existing encryption test covers DOCX.

Selected command output from the final run follows.

```text
PASS: saved experiment comparison matches
baseline verified
word verified
mixed verified
sqrt verified
logistic verified
hierarchy verified
PASS: schema and generated types match
platform win32 -- Python 3.13.17, pytest-9.2.0, pluggy-1.7.0
collected 108 items
============================= 108 passed in 4.93s =============================
PASS: v2 migration, typed cycles, proposal baselines, review invalidation, execution, coverage and corrupt links
PASS: preview parity, shared criterion, isolated approvals, stale repair and source coverage
PASS: pinned history after reorder, clarification, restore and replacement analysis
PASS: populated v3 migration, deterministic discovery, edit guard, immutable intake, limits, invalid drafts and provenance
PASS: v4 migration, original and edited text, stale preview, immutable provenance and invalid source rejection
PASS: populated browser project round trips through strict Python schema
PASS: project identity, adapters, round trips, drafts, history, stale responses, strict imports and credential exclusion
> lint
> eslint src
> build
> tsc --noEmit && vite build
vite v7.3.2 building client environment for production...
✓ 1772 modules transformed.
dist/assets/index-B_AFldTo.css                                   27.61 kB │ gzip:   7.23 kB
dist/assets/index-DhFM6Zed.js                                   331.17 kB │ gzip: 104.60 kB
✓ built in 3.40s
> test
> node smoke.mjs --screenshots
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v5 project round trip
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
