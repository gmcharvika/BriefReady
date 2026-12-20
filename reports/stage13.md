# Stage 13 · Test Case Studio verification

Local checkpoint from `9f9fc44` on `upgrade/briefready-v2`. The protected main
branch stays at `921f6b7`. No model changes, dependency installs, provider
requests, deployment or push. Tests use the existing local classifier, demo
data, loopback Chrome servers and injected mock responses.

## Design and scope

- No portable schema or API change. Each test uses its stable UUID, versioned
  requirement and criterion pins, Given/When/Then content and origin. History
  retains the original suggestion, edits, review actions and any execution
  evidence. The detail panel shows the pinned source even after it changes.
- The editor permits multiple requirements and criteria. Each requirement
  needs a current non-rejected criterion, and every criterion needs a selected
  requirement. Only approved current criteria can support approval. Saving
  an edit requires another review. Stale tests must be rechecked and saved
  with current links before approval.
- Coverage uses the shared trace index. A requirement needs at least one
  current approved criterion and at least one current approved test for each
  such criterion. Project totals are independent of the list filters.
  Test approval never grants requirement approval or creates a result.
  Recording a run remains a domain API operation. Previously recorded results
  are displayed for their own revision only.
- One editable suggestion per chosen requirement and criterion pair. English
  cues in a condition such as "exactly", "empty" or "at the limit" suggest
  an edge case. Failure or denial cues in the condition or expectation suggest
  a negative test. Otherwise the label defaults to positive. Labels are
  guidance and can be wrong. Steps keep the condition, source wording and
  expectation, including any explicit target. No inverse behavior, guessed
  numeric boundary or missing business decision is generated. Incomplete
  placeholders and oversized steps require manual input.
- Both downloads contain the matching list with revision IDs, original and
  latest origins, review status, stale flag and execution state. The CSV
  writer quotes every cell, doubles quotes and reuses the classifier's
  spreadsheet formula guard. Markdown places every untrusted line in an
  indented literal block. Files can contain sensitive project text.
- Native labels, modal editing, keyboard selection, focus transfer to details,
  live counts and a single-column mobile layout complement the desktop list
  and inspector. The tests cover Chrome keyboard and viewport behavior.
  No screen-reader hardware or external deployment was used.

## Reproduction

From the repository root run the saved experiment comparison and verification
scripts, `scripts/project_schema.py --check` and `scripts/test_offline.py`
with the project Python environment. In `frontend`, run `node project.test.mjs`,
`npm.cmd run lint`, `npm.cmd run build`, and `npm.cmd test` with the options
below. The hosted smoke and `node document-offline.mjs` run separately.
Local screenshots are in the ignored `frontend/screenshots/` folder, including
`test-studio.png` and `test-studio-mobile.png`.

The initial Chrome selector for When also matched criterion text. The test
now selects the exact accessible textbox name. It exercises generation,
blocked approval, explicit approval and rejection, edits, filter-scoped
downloads, keyboard selection, 360 px layout, stale repair, project reopening,
history and navigation across the cockpit, criteria, map and impact views.

## Selected verification output

All invocations exited successfully. Prettier checked all changed frontend files.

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
tests\test_api_backend.py .............................................. [ 42%]
tests\test_arff_parser.py ..............................                 [ 73%]
tests\test_classify.py ...............                                   [ 87%]
tests\test_hosted.py .....                                               [ 91%]
tests\test_stage2_pipeline.py .......                                    [ 98%]
tests\test_stage5f.py ..                                                 [100%]
============================= 108 passed in 8.31s =============================
PASS: positive, negative and edge suggestions, test revision and result isolation, review gates, stale repair, export escaping, coverage, impact and v7 migration
PASS: isolated impact paths, cycle, suggestions, v7 migration, stale guards, discard, atomic application, history and restoration
PASS: map direction, suggestion states, cycle, symmetric conflicts, filters, excluded stale/rejected links, reopening, 100 nodes and 300 routed edges
PASS: criterion generation, confirmed answer pins, invalid imports, review gates, stale restoration, approved exports, v6 migration and v8 persistence
PASS: local suggestions, gap severity, shared and indirect links, active and dismissed findings, priority order, revisions and draft round trip
PASS: quality positive and negative rules, source, coverage, questions, revision and pair pins, rejected imports, v5 migration and v8 reopening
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
✓ 1791 modules transformed.
dist/assets/index-C0karAgi.css                                   39.99 kB │ gzip:   9.92 kB
dist/assets/index-BHrsrjap.js                                   423.04 kB │ gzip: 132.29 kB
✓ built in 5.27s
> test
> node smoke.mjs --cases --screenshots
PASS: Studio creation, keyboard, approvals, rejection, filtered downloads, mobile, stale repair, history, reopen, map, cockpit and impact links
> test
> node smoke.mjs --impact --screenshots
PASS: Chrome proposal isolation, deletion preview, path highlights, draft retention, revision, mobile, cancel, apply and reopen
> test
> node smoke.mjs --map --screenshots
PASS: readiness links, isolated nodes, link validation, direction, edit/review, cycles, map/list, keyboard pan, zoom/fit/reset, navigation, history, reopening, stale repair, mobile
> test
> node smoke.mjs --criteria --screenshots
PASS: criterion generation, keyboard navigation, shared custom editing, approval, rejection, v8 save/reopen, history, approved-only exports, stale revision and mobile recheck
> test
> node smoke.mjs --screenshots
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons
PASS: eight cockpit controls, no comparison state, filters, keyboard dismissal, project isolation, save/reopen, restore and 820/390/320 layouts
PASS: priorities, suggestion and custom edit, both submission guards, requirement and quality navigation, deferral, filters and mobile
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v8 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
PASS: hosted Test Case Studio reads approved test coverage
PASS: hosted impact preview and map preserve project history
PASS: production Studio renders linked criterion and approved final brief
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
> node document-offline.mjs
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
