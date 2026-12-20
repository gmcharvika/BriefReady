# Stage 9A verification

20 December 2026 · Windows · Node v24.15.0 · installed headless Chrome

The upgrade branch started clean at `170332d`. Local main was `921f6b7`.
Schema generation, offline tests, adapter tests, lint, the production build
and all browser runs completed in sequence with exit code 0.

## Observed behavior

| Check | Evidence |
| --- | --- |
| Opt in | Direct input remained the default. Switching from a partially completed guide to direct input and back retained both descriptions, selections and step. A blank review produced an empty description and disabled analysis. |
| Context | Choosing Online shop exposed shopper and seller options and order tracking. Both users and a custom gift wrapping feature reached review. Unselected product browsing, example text, skipped design and empty additional information were absent. Changing project type in the adapter preserved earlier choices for explicit removal. |
| Review | Editing the description and then the answers blocked submission until resolution. The browser reopened that unresolved state and exercised both replacing and keeping edits. Pressing Enter in the name field did not analyze. |
| Request | No POST occurred before the explicit Analyze action. The single offline request contained exactly the reviewed description and demo mode. An extra planning note and the direct draft stayed out of it. Project history showed the submitted text. The downloaded project kept the guided source and survived exact comparison after reopen. |
| Recovery | The partial draft had no analysis events. New and Open prompted before discarding unsaved work. Cancel preserved the draft. Confirm restored the downloaded step and custom text. A synthetic beforeunload event was prevented while dirty and allowed after download. |
| Validation | Populated v3 migration preserved historical records and coverage. V2 migration preserved events and v1 retained its imported state. Invalid steps, unknown or duplicate suggestions, invalid method and answer combinations, conflicting source text, overlong input and synthetic credential patterns were rejected. A v4 file with discovery and trace records round-tripped through strict Python model validation. |
| Accessibility | Keyboard Enter and Space, pressed state, step heading focus, progress values, labelled text boxes, grouped questions and expandable help were checked. Tested reduced motion and horizontal fit at 320, 390, 768 and 1366 CSS pixels. Desktop, mobile and review screenshots were inspected. |
| Regression | Direct editing, samples, requirements, corrections, answers, approvals, history, cancellation, JSON, Markdown, print, model lab, hosted access and local mock-provider flows passed. The hosted production build preserved trace history when starting a guided draft. |

## Reproduce

Run from the repository root with the installed environment and loopback
ports 18751 and 18752 available.

```powershell
.\.venv\Scripts\python.exe -B scripts/project_schema.py --check
.\.venv\Scripts\python.exe -B scripts/test_offline.py
Set-Location frontend
node project.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd test -- --screenshots
npm.cmd test -- --mock-live
npm.cmd test -- --hosted
```

For a targeted run use `node smoke.mjs --discovery --screenshots` in
`frontend`. Local images in the ignored `frontend/screenshots/` folder are
`discovery-desktop.png`, `discovery-mobile.png` and `discovery-review.png`.

## Selected regression output

```text
PASS: schema and generated types match
platform win32 -- Python 3.13.17, pytest-9.2.0, pluggy-1.7.0
collected 92 items
tests\test_api_backend.py .............................................. [ 50%]
tests\test_arff_parser.py ..............................                 [ 85%]
tests\test_hosted.py ....                                                [ 90%]
tests\test_stage2_pipeline.py .......                                    [ 97%]
tests\test_stage5f.py ..                                                 [100%]
============================= 92 passed in 4.72s ==============================
PASS: v2 migration, typed cycles, proposal baselines, review invalidation, execution, coverage and corrupt links
PASS: preview parity, shared criterion, isolated approvals, stale repair and source coverage
PASS: pinned history after reorder, clarification, restore and replacement analysis
PASS: populated v3 migration, deterministic discovery, edit guard, immutable intake, limits, invalid drafts and provenance
PASS: populated browser project round trips through strict Python schema
PASS: project identity, adapters, round trips, drafts, history, stale responses, strict imports and credential exclusion
> lint
> eslint src
> build
> tsc --noEmit && vite build
vite v7.3.2 building client environment for production...
✓ 1761 modules transformed.
dist/assets/index-Ct1fD8wR.css                                 23.36 kB │ gzip:  6.27 kB
dist/assets/index-DEdFFPGs.js                                 300.97 kB │ gzip: 94.20 kB
✓ built in 2.49s
> test
> node smoke.mjs --screenshots
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v4 project round trip
PASS: hosted guided draft preserves existing trace history
PASS: production same-origin access challenge, rejection, unlock and reload
```

## Limits

The guide uses a fixed English catalogue. Choice labels are persisted and
need migration if renamed. A skipped topic and an unanswered topic both
remain blank. User edits take precedence after explicit resolution. The
download contains structured answers even if a user omits them from analysis.
Files are plain text, capped at 4 MiB, and require manual saving. Older
files supply no inferred intake method. Browser checks used Chrome and a
local hosted configuration. No screen-reader audit, cross-browser testing,
live Gemini request, document upload or remote deployment was performed.
