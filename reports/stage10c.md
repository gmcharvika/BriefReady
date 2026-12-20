# Stage 10C · Acceptance Criteria Studio

Local work on upgrade/briefready-v2 from e19d840. Main remains 921f6b7.

## Evidence and decisions

- The Studio uses createEntity, editEntity and reviewEntity. The graph and
  project history remain authoritative. Generating opens a preview. Only
  saving it creates a pending version. A saved draft can be reviewed,
  approved or rejected. Changes and relinking create a new pending version.
  Approval never approves a requirement or marks a test passed.
- Version 7 adds answerIds to criterion content. Each ID must identify a
  confirmed question within at least one pinned requirement snapshot at
  the time of the edit. Duplicate, open, unknown and unrelated IDs fail
  validation. General questions without direct requirement links cannot
  supply criterion evidence. A revision can use several confirmed answers.
  Suggestions begin from the selected text or one confirmed answer.
- A leading conditional phrase such as “When a reader searches,” can
  supply the condition. Otherwise a visible marker asks when the rule
  applies. The expected result uses the remaining wording or the selected
  answer verbatim, with outer whitespace removed. A single recognized
  quantity can supply a target and unit, including common qualifiers.
  Multiple numbers or comparison symbols require manual interpretation.
  No model, inferred performance budget or assumed business rule is used.
- Incomplete marked criteria can be stored and rejected. Both the UI
  and domain prevent approval with ⟦ or ⟧ markers. The numeric filter
  counts a digit in an explicit threshold or a recognized numeric unit
  in the expected result of a current approved criterion. Numbers may
  describe context instead of a target. Spelled-out limits and qualitative
  outcomes need human review. No automated semantic validation is claimed.
- A changed requirement or linked answer can make shared evidence stale.
  Review shows previous evidence and current requirements. The reviewer
  reselects applicable answers and confirms the new links before saving.
  Prior versions remain in Project history under Criterion. A replacement
  analysis keeps the earlier criteria in history outside the active Studio.
- Quality cockpit opens the matching Studio requirement. Approved current
  links feed the existing design coverage calculation. Revising or withdrawing
  approved criteria can reopen human review and stale linked tests. This
  stage adds no test editor or execution workflow.
- Current approved criteria appear in the final brief, Markdown, print view
  and the JSON approvedAcceptanceCriteria array. Confirmed answers are
  labelled separately. Draft, reviewed-only, rejected and stale criteria
  remain outside the approval section. Use project files for the full history.
- Versions 1–6 migrate in memory. Prior criteria get empty answer ID lists,
  preserving existing approval records and avoiding invented provenance.
  The 4 MiB project cap, schema validation and text safeguards still apply.
  Save a new copy for version 7. No dependency or backend API changes.

## Local checks

Domain fixtures exercise numeric and ambiguous text, explicit conditions,
answer pins, incomplete approval, rejected and malformed records, revisions,
migration, stale evidence and test coverage. Chrome exercises keyboard entry,
discard protection, shared links, review states, exports, reopening, history,
answer revision and explicit stale review at 820, 390 and 320 pixels.
Screenshots are local in frontend/screenshots/criteria.png and
frontend/screenshots/criteria-mobile.png. Hosted checks use the local build
with simulated access controls. Provider tests use a local double. No
credentials, live Gemini, training, push or deployment. Physical-device
and manual screen-reader testing remain unverified.

Selected output from the regression run follows.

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
============================= 108 passed in 8.29s =============================
PASS: criterion generation, confirmed answer pins, invalid imports, review gates, stale restoration, approved exports, v6 migration and v7 persistence
PASS: local suggestions, gap severity, shared and indirect links, active and dismissed findings, priority order, revisions and draft round trip
PASS: quality positive and negative rules, source, coverage, questions, revision and pair pins, rejected imports, v5 migration and v7 reopening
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
✓ 1780 modules transformed.
dist/assets/index-179VKvpI.css                                   33.08 kB │ gzip:   8.41 kB
dist/assets/index-B-Ms4mt9.js                                   371.74 kB │ gzip: 117.56 kB
✓ built in 5.06s
> test
> node smoke.mjs --criteria --screenshots
PASS: criterion generation, keyboard navigation, shared custom editing, approval, rejection, v7 save/reopen, history, approved-only exports, stale revision and mobile recheck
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
PASS: production hosted v2 migration and populated v7 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
PASS: production Studio renders linked criterion and approved final brief
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
