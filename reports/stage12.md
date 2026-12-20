# Stage 12 verification · What-if impact analyzer

Local checkpoint on `upgrade/briefready-v2` from `32e2ab2`. Main remains at
`921f6b7`. No installs, remote operations, model work or live provider calls.

## Decision boundary

- The preview reads the active requirement revision, linked evidence and
  review decisions. It stores edits in UI memory, separate from project data.
  Navigation to the map preserves unsaved input. Saving a proposal appends a
  trace event. Downloading the project persists saved records.
- Breadth-first traversal follows approved current links from prerequisite
  to dependent and from general requirement to refinement. Conflicts work
  in both directions. One shortest path per reachable requirement bounds
  cyclic traversal. The map and text routes use the same edge IDs.
- The comparison includes unresolved and answered questions linked directly
  or via gaps. It lists pinned criteria, tests including shared criteria,
  relationship reviews and human decisions that would reopen. The graph
  reflects recorded links only. No semantic inference or automatic repair.
- Review acknowledgement captures a project head and a proposal revision.
  Application checks both and the pinned requirement. One history event
  records the exact replacement, proposal pin and affected decisions.
  Serialization validates the complete candidate before UI replacement.
  An earlier draft or already applied proposal cannot be replayed. Discard
  preserves history. Import checks the previous snapshot, operation kind,
  target and wording. Historical records are unsigned local data.
- Existing evidence and model outputs are retained and flagged for review.
  Affected criteria and tests become stale, as do relationships that pin the
  changed endpoint. Confirmed paths reopen reviews without changing dependent
  text. Previously stale evidence stays outside the new impact list.
- Only one replacement of up to 1,000 characters is supported per application.
  Deletion, other scenarios and migrated proposals are preview only.
  Schema 8 migrates earlier files without guessing the intended operation.
  The existing 4 MiB limit applies. For safety, revisions and trace edits
  can require a new proposal review even when an edit falls outside its path.
  This conservative refresh does not revoke unrelated requirement approvals.

## Evidence

- Ran schema and saved experiment drift checks, Python offline tests, browser
  project adapter tests, lint, type checking and a Vite production build.
- Chrome exercised preview file equality, map edge and node highlights, draft
  retention, saved revision reopening, review cancellation, explicit application
  at 360 px and reopening the result. The workflow counted only the initial
  demo analysis request. Screenshots in the ignored local folder
  `frontend/screenshots/` include `impact.png` and `impact-mobile.png`.
  An initial test attempted to click a desktop-only file control on mobile.
  The test now returns to desktop for the file download after applying on mobile.
- Regressions cover map, criteria, standard demo, injected mock responses,
  hosted authentication on loopback and document isolation. No deployed
  environment or assistive-technology device was used.

## Follow-up checks

The combined invocation exited during hosted startup with Windows status
-1073740791. No failing assertion was recorded. The remaining commands passed
on retry and then passed independently with exit status 0. The separate
`npm.cmd test -- --hosted` run also verified map highlights and unchanged
history from the analyzer. The separate `node document-offline.mjs` run
verified timeout recovery and zero POSTs. The cause of the initial process
exit is unknown.

Repeated `node project.test.mjs` with additional checks for restoration after
application, unchanged prior history, rejection of forged wording and indirect
review invalidation in a cycle. All passed. Prettier checks passed on the new
analyzer, its styles, domain module, tests and smoke driver.

## Selected local output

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
============================= 108 passed in 8.00s =============================
PASS: isolated impact paths, cycle, suggestions, v7 migration, stale guards, discard, atomic application and history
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
✓ 1788 modules transformed.
dist/assets/index-DK9dQoHo.css                                   38.48 kB │ gzip:   9.65 kB
dist/assets/index-BqNJOf3y.js                                   408.21 kB │ gzip: 128.55 kB
✓ built in 4.89s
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
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v8 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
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
