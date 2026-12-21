# Stage 16A release audit · 21 December 2026

**Ready for local acceptance testing. Remote release remains on hold.**
Audited `upgrade/briefready-v2` at `7f877dd` against the
[roadmap](../BRIEFREADY_V2_ROADMAP.md), [project design](../STAGE8_DESIGN.md)
and stage evidence below. Main stayed at `921f6b7`. No release blocker
reproduced locally. Changes are confined to tests, a synthetic project and
documentation. No new dependency, product change, installation, training,
provider call, push or deployment.

## Start locally

Use two Windows PowerShell terminals at the repository root with the existing
Python 3.13 environment, Node 24 and installed frontend packages. These
commands use the offline settings constructor directly and bind to loopback.
Stop each server with Ctrl+C. Keep the browser in demo mode.

**Terminal one**

```powershell
.\.venv\Scripts\python.exe -B -c "import sys, uvicorn; sys.path.insert(0,'src'); from briefready.api.app import create_app; from briefready.config import Settings; uvicorn.run(create_app(Settings(cors_origins=('http://127.0.0.1:5173',))),host='127.0.0.1',port=8000,access_log=False)"
```

**Terminal two**

```powershell
Set-Location frontend
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000'
npm.cmd run dev
```

Open [Workspace](http://127.0.0.1:5173/), [API health](http://127.0.0.1:8000/health)
or [API documentation](http://127.0.0.1:8000/docs). Use the exact loopback
host above for CORS. These are manual ports. The automated Chrome suite
starts its own servers on 18751 and 18752.

## Five-minute demonstration

1. Save existing work. Under **Project files → Open project**, choose
   [library.briefready.json](../examples/library.briefready.json). This
   simulated campus review uses the real local classifier and demo extraction.
   Its decisions are illustrative. No real student data or live AI was used.
2. Inspect the guided discovery source and edited description in Workspace
   or Project history. Five statements cover catalogue search and reservations,
   returns, search time, security and exam load. Avoid reanalysis during the tour.
3. In Requirements compare REQ-002's Usability prediction with the Functional
   correction and reason. Try “Librarians must be able to manage returns.”
   in Classifier. Its prediction leaves the project untouched. Model lab
   explains the limits of this result.
4. In Clarifications inspect Q-001 (“Within 2 seconds.”) and leave Q-002
   open. Check the three approved and two pending requirements. Follow
   REQ-003 through Acceptance criteria and Test Case Studio. Both designs
   are approved. There is no execution evidence.
5. Follow REQ-003's dependency on REQ-001 in Requirement map. In Impact
   analyzer open the proposal to search by title or author. Inspect affected
   records and leave the wording unapplied. Use Quality cockpit and the
   Traceability matrix to inspect gaps and coverage.
6. In Final brief compare draft and approved content. REQ-004's security
   wording is excluded from approved content. Check unresolved counts and
   export DOCX, JSON, CSV, Markdown and Print → Save as PDF. Save the project
   separately, reopen and confirm the proposal and 12 history events remain.
   To try applying the proposal, use a copy after exporting the baseline.

## Feature and integration audit

| Evidence | Connection checked in this run |
| --- | --- |
| [7A](../experiments/stage7a/README.md), [7B](../experiments/stage7b/README.md), [9C](stage9c.md) | Saved inference, comparison drift check and standalone API parity. Classifier and Model lab deliberately have no project write path. |
| [8A–E](stage8de.md) | Version 9 envelope, stable IDs, exact revision pins, history, restoration, review invalidation, schema parity, strict imports, v1–8 migration fixtures and lossless reopen. |
| [9A](stage9a.md), [9B](stage9b.md) | Direct, guided and document inputs share explicit analysis and preserve original evidence, edits and pending drafts. |
| [10A](stage10a.md), [10B](stage10b.md), [10C](stage10c.md) | Derived findings, revision dismissals, shared questions, answer revisions, criterion provenance and approved-only scope. |
| [11](stage11.md), [12](stage12.md) | Readiness navigation, typed links, cycles, disconnected nodes, stale paths, isolated previews, guarded atomic wording changes and restoration. |
| [13](stage13.md), [14](stage14.md) | Linked test design and coverage, stale repair, matrix navigation, revision-specific report settings, escaping and exclusion of unapproved content. |
| [15](stage15.md) | All 13 screens, guide, glossary, command search, next actions, keyboard focus, accessible button names, reduced motion and overflow at desktop, tablet and mobile widths. |

## Release evidence

### Production build and document readers

- TypeScript, lint and Vite 7.3.2 passed. The production directory contained
  17 files (2,704,028 bytes), including the lazily loaded extraction workers.
  No source maps, Python, model files, project JSON or DOCX in that output.
- The new synthetic AES-256 PDF fixture is created in memory with fresh
  random key material. PDF.js with the supplied password recovered
  “Campus catalogue”. Without it, intake offered an unlocked-copy remedy.
  Development and local hosted tests compared the complete saved document
  before and after rejection and imported an unencrypted PDF next. The
  isolated production test preserved a manual edit and retried a Chrome PDF.
  Zero POSTs during these rejection checks. Hosted intake now counts actual
  POSTs instead of relying on a constant callback. Isolated production also
  tested multiple files, a real 20-second stall and TXT recovery.
- Browser sample test reopened and resaved the project, compared both JSON
  snapshots, CSV and Markdown to domain output and each selected section's
  text to preview and DOCX XML. No analysis POST. Chrome PDF page counts
  were 7 draft, 6 approved and 22 for the long stress report.
- Installed Microsoft Word 16.0 opened all three exports with macros disabled.
  Each had a native table and accepted an in-memory edit discarded on close.
  Word rendered 5 draft, 5 approved and 16 long pages. The long fixture uses
  the original Campus library title. Its final marker and history survived.
  PDF.js checked Word PDFs and both library Chrome PDFs for blank pages and
  text bounds. None detected. Both readers preserved the ampersand title,
  separate cover, revision history and draft-only security wording. Page
  counts need not agree across readers. These are automated checks, not a
  visual inspection of every table cell. Local files are under
  `frontend/screenshots/release/` and excluded from Git.

### Security and packaging

- Local Git scan covered all 28 reachable commits at baseline, commit messages,
  historical filename checks and 430 unique blobs (including four binary).
  Patterns covered common provider keys, private key markers, long literal
  assignments and bearer values. All nine pattern hits were synthetic test
  literals across versions of two test modules. No suspect secret paths or
  unresolved matches. Same content patterns returned zero in dist and the
  example. No values logged. This cannot exclude unknown formats, encoded
  material, unreachable objects or exposure outside this clone.
- Offline npm dependency tree and pip check passed. All 193 npm lock entries
  had registry URLs and SHA-512 integrity metadata. Install hooks were listed
  for esbuild and fsevents. All 40 runtime pins matched. 4,186 hashed Python
  source/native files matched installed RECORD entries. Local metadata is
  not independent proof of supply-chain integrity. No fresh advisory feed,
  registry audit or container vulnerability scan was authorized. Check these
  before release. Load only trusted joblib artifacts.
- Hosted tests exercised 401 before quota use, cross-site and live-mode
  refusal, JSON-only requests, oversized bodies, 50-statement classifier
  limit, 429 and fail-closed 503. The [runbook](../HOSTING.md) specifies
  20 per code per minute, 60 global per minute and 500 per 24 hours.
  Backend tests stubbed Redis HTTP. Local hosted Chrome used the built
  frontend with a synthetic unlock and quota reservation stub. No real
  Redis, edge proxy or hosted deployment was tested. Mock-live was one
  analysis and three updates against an injected local provider only.
- Project import caps files at 4 MiB before strict UTF-8 decoding. Tests
  covered invalid references, stale revisions, unsupported formats, unsafe
  content, unsaved work and recovery. Projects and downloads contain plain
  text, may include original sources and are unsigned. Imported approvals
  are user claims. Keep a separate saved backup. Document intake caps files
  at 3 MiB, PDFs at 25 pages, extraction at 20,000 characters and analysis
  at 12,000. Archive controls and remaining parser risks are in [9B](stage9b.md).
- Inspected Vercel rewrites, function includes/excludes, response headers,
  ignore files and Docker stages. Static build uses the evaluation JSON.
  Runtime includes API, source and model. Docker uses a non-root single
  worker. No clean Linux build, image pull, cold start or remote rollback
  was performed. Verify package size, native wheels, checksum, access and
  CSP at the actual host before enabling access.

### Data and model

No diff against main for data, models or the historical evaluation JSON.
Backend tests verified raw data, deduplication and split separation. The
3,560 clean records comprise 2,858 train and 702 held-out records with
disjoint projects and normalized text. Joined the saved test IDs to clean
text, predicted with the saved pipeline only and compared the complete
confusion matrix and five metrics to [historical results](model_evaluation.md).
Accuracy 0.606838, macro precision 0.451463, macro recall 0.372014, macro
F1 0.362468 and weighted F1 0.576469 all reproduced. This replays existing
evidence. It supplies no new independent validation. Stage 7A recomputed
scores from six saved prediction sets. Stage 7B analysis verified 3 × 2,858
predictions and 15 outer folds with no tracked drift. No fitting occurred.
Keep the original classifier. Rare classes, especially Legal, require review.
Margins are uncalibrated.

SHA-256 of working files

```text
3fc6990b96be880e972489683e49212ca19c70abcf54045d79fa1a840b76f4fc  models/briefready_pipeline.joblib
66fb581646c2b81f10321e33c044ac6d4179bd15186e4a75c6706c1fc13a8e74  data/processed/promise_plus_clean.csv
46efbe715a5d49163b3ea6a34e06f498c1fb6b32d3e13f19d2fc9dfa1835a71e  data/processed/split_assignments.csv
```

## Remaining gates and limits

- [ ] On physical Android Chrome and iOS Safari test both orientations,
  touch menus, map/list, virtual keyboard, file picker, downloads and reopen.
- [ ] With NVDA or VoiceOver verify landmarks, status announcements,
  dialog focus return, Escape, table headings and error recovery. Try
  keyboard only, 200–400% zoom, forced colors and reduced motion. Automated
  samples cannot establish accessibility conformance.
- [ ] Visually inspect cover spacing, repeated headers, wrapping, long rows,
  special characters and page breaks in Word and LibreOffice. Edit and
  resave a copy. Check actual printer output. LibreOffice was not tested.
- [ ] Exercise near-limit projects and interrupted saves on target hardware.
  Automated graph fixtures reached 100 nodes and 300 edges. No broad load
  or memory guarantee. No autosave, OCR, password unlocking, automated
  execution, collaborative sign-off or deletion application. Quality and
  discovery guidance are heuristic. Only wording proposals can be applied.
- [ ] After separate authorization, complete current advisory review,
  Linux packaging, hosted privacy and log review, live quota enforcement,
  abuse controls, load and rollback rehearsal per HOSTING.md. Verify the
  prior build can serve again and keep v9 backups before rollback. Do not
  assume older versions can read newer files. Live Gemini remains untested
  in this stage and disabled in hosted mode.

## Reproduction and selected output

Run from the root with existing dependencies. Run each browser command
sequentially. The library flag opens the checked-in sample and writes
local exports. Word rendering and the local inventory checks above were
separate audit actions.

```powershell
.\.venv\Scripts\python.exe -B scripts/lab_comparison.py --check
.\.venv\Scripts\python.exe -B experiments/stage7a/verify.py
.\.venv\Scripts\python.exe -B experiments/stage7b/analyze.py
.\.venv\Scripts\python.exe -B scripts/project_schema.py --check
.\.venv\Scripts\python.exe -B scripts/test_offline.py
.\.venv\Scripts\python.exe -B -m pip --disable-pip-version-check check
Set-Location frontend
npm.cmd ls --all --offline
node project.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd test -- --experience
npm.cmd test
npm.cmd test -- --report
npm.cmd test -- --report --library
npm.cmd test -- --cases
npm.cmd test -- --impact
npm.cmd test -- --map
npm.cmd test -- --criteria
npm.cmd test -- --mock-live
npm.cmd test -- --hosted
node document-offline.mjs
```

```text
PASS: saved experiment comparison matches
baseline verified
word verified
mixed verified
sqrt verified
logistic verified
hierarchy verified
PASS: schema and generated types match
============================= 108 passed in 5.35s =============================
PASS: navigation completeness, guide coverage, search entities, recommendation state, deferred questions and read-only behavior
PASS: empty matrix, approved scope, linked records, proposal and stale exclusions, escaping, section isolation and v8 migration
PASS: positive, negative and edge suggestions, test revision and result isolation, review gates, stale repair, export escaping, coverage, impact and v7 migration
PASS: isolated impact paths, cycle, suggestions, v7 migration, stale guards, discard, atomic application, history and restoration
PASS: map direction, suggestion states, cycle, symmetric conflicts, filters, excluded stale/rejected links, reopening, 100 nodes and 300 routed edges
PASS: criterion generation, confirmed answer pins, invalid imports, review gates, stale restoration, approved exports, v6 migration and v9 persistence
PASS: local suggestions, gap severity, shared and indirect links, active and dismissed findings, priority order, revisions and draft round trip
PASS: quality positive and negative rules, source, coverage, questions, revision and pair pins, rejected imports, v5 migration and v9 reopening
PASS: v2 migration, typed cycles, proposal baselines, review invalidation, execution, coverage and corrupt links
PASS: preview parity, shared criterion, isolated approvals, stale repair and source coverage
PASS: pinned history after reorder, clarification, restore and replacement analysis
PASS: populated v3 migration, deterministic discovery, edit guard, immutable intake, limits, invalid drafts and provenance
PASS: v4 migration, original and edited text, stale preview, immutable provenance and invalid source rejection
PASS: populated browser project round trips through strict Python schema
PASS: project identity, adapters, round trips, drafts, history, stale responses, strict imports and credential exclusion
vite v7.3.2 building client environment for production...
✓ 1844 modules transformed.
✓ built in 4.22s
> node smoke.mjs --experience
PASS: 13 views at 1440px, focus, accessible button names, reduced motion, page overflow
PASS: 13 views at 820px, focus, accessible button names, reduced motion, page overflow
PASS: 13 views at 390px, focus, accessible button names, reduced motion, page overflow
Text contrast samples 4013 issues []
PASS: keyboard search, glossary, same-page targeting, recommendations, editable sample and project isolation
> node smoke.mjs
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: encrypted PDF positive control, rejection and preserved preview without submission
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons
PASS: eight cockpit controls, no comparison state, filters, keyboard dismissal, project isolation, save/reopen, restore and 820/390/320 layouts
PASS: priorities, suggestion and custom edit, both submission guards, requirement and quality navigation, deferral, filters and mobile
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> node smoke.mjs --report
PASS: matrix filters, navigation, escaped downloads, approved exclusions, DOCX XML, settings persistence, mobile and 22 printed pages with last fixture and revision history
> node smoke.mjs --cases
PASS: Studio creation, keyboard, approvals, rejection, filtered downloads, mobile, stale repair, history, reopen, map, cockpit and impact links
> node smoke.mjs --impact
PASS: Chrome proposal isolation, deletion preview, path highlights, draft retention, revision, mobile, cancel, apply and reopen
> node smoke.mjs --map
PASS: readiness links, isolated nodes, link validation, direction, edit/review, cycles, map/list, keyboard pan, zoom/fit/reset, navigation, history, reopening, stale repair, mobile
> node smoke.mjs --criteria
PASS: criterion generation, keyboard navigation, shared custom editing, approval, rejection, v9 save/reopen, history, approved-only exports, stale revision and mobile recheck
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> node smoke.mjs --report --library
PASS: library project round trip, preview and exports draft
PASS: library project round trip, preview and exports approved
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v9 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
PASS: hosted Test Case Studio reads approved test coverage
PASS: hosted impact preview and map preserve project history
PASS: production Studio renders linked criterion and approved final brief
PASS: production DOCX download and traceability matrix
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: encrypted PDF positive control, rejection and preserved preview without submission
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
> node document-offline.mjs
PASS: isolated production encrypted PDF rejection, edits retained, unlocked PDF retry
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
