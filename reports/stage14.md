# Stage 14 · Traceability and SRS verification

Local development on `upgrade/briefready-v2` from `936c7c9`. The main branch
remains at `921f6b7`. No model changes, retraining, external providers,
dependency installs, remote writes or deployment.

## Design and export boundaries

- The matrix uses the active UUIDs, revision pins, original source excerpts,
  saved ML predictions, simulated or provider suggestions and human decisions.
  Questions follow explicit links and gap links. Missing, proposed, reviewed,
  approved, rejected and stale states come from the trace index. A requirement
  with any stale link can also have current coverage through other links.
  Counts use the entire active brief. Search and filters scope the table CSV.
- The specification has eleven optional sections and a mandatory cover.
  The shared report projection produces the preview, print, CSV, Markdown,
  DOCX and JSON for the same head revision. A full draft JSON retains the
  original API brief and compatibility records. Partial and approved-only
  JSON exclude this extra payload. Omitted sections do not erase references
  in other selected sections, such as criterion IDs in the test section.
- Draft mode includes pending designs with their status. Both modes exclude
  stale and rejected designs and relationships. Approved mode further checks
  every linked requirement and criterion. Approval reflects human review
  of the design. It cannot establish a passing test. The approved scope
  omits unreviewed narrative and general questions. Unresolved items and
  exclusions are counted on the cover. Check source excerpts before sharing.
- Scope comes from the submitted description. Guided analysis can also supply
  user groups and constraints. No inference is made for absent answers.
  Revision history is an event summary for the active analysis. Historical
  project text, private notes and proposal bodies are not reproduced there.
- Version 9 adds bounded, validated report settings to the existing 4 MiB
  project file. Older files migrate to default draft settings without new
  approval or history events. Settings are separate from revision history.
- The existing approved ZIP library packages editable WordprocessingML.
  Only fixed internal part names and a local document relationship are
  written. User text is XML escaped. No macros or external assets. CSV cells
  use the existing formula guard, double quotes and CRLF record separators.
  Markdown uses indented literal blocks for user content.
- Browser print uses A4 margins, a separate cover, grouped entries and
  repeating table headers. Actual pagination depends on the reader, font
  availability and printer settings. Word output was tested structurally,
  with no desktop Word or LibreOffice rendering comparison. No new library
  was needed.

## Evidence

The targeted Chrome scenario opened a populated project, followed matrix
links, filtered the CSV, edited metadata containing special characters and
downloaded full and approved reports. It parsed the ZIP and document XML,
checked exclusion of an omitted criterion and an unapproved requirement,
saved and reopened settings, and checked a 360 px viewport. The long fixture
added 22 criteria. PDF.js read every printed page, checked the cover break,
nonempty pages, last fixture marker and revision history. Local screenshots
are in the ignored `frontend/screenshots/` directory as `matrix.png` and
`srs.png`. An initial selector for the content dropdown included option text.
The corrected test selects the combobox by its exact accessible name.
The question navigation test now anchors the Q-001 label so it cannot select
REQ-001. The wider demo regression caught missing source IDs in Markdown
following replacement analysis. The shared row label now includes the source
ID whenever it differs from the stable display ID. Coverage joins by UUID.

Reproduce with the repository schema, saved-experiment and offline Python
checks, then run the project adapter, lint, build and Chrome commands below
from `frontend`. The mock provider and hosted server are local fixtures.
Hosted and offline document verification use separate invocations.

## Selected local output

Final suite, hosted smoke and document checks exited successfully. Prettier checked all changed hand-written frontend files. The final PDF contained 22 nonempty pages.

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
============================= 108 passed in 8.32s =============================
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
> lint
> eslint src
> build
> tsc --noEmit && vite build
vite v7.3.2 building client environment for production...
✓ 1841 modules transformed.
dist/assets/index-BvE1frsE.css                                   42.74 kB │ gzip:  10.58 kB
dist/assets/index-native-DzB6InWI.js                            171.75 kB │ gzip:  75.17 kB
dist/assets/index-BGiEb04D.js                                   439.71 kB │ gzip: 137.51 kB
✓ built in 5.36s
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
> node smoke.mjs --report --screenshots
PASS: matrix filters, navigation, escaped downloads, approved exclusions, DOCX XML, settings persistence, mobile and 22 printed pages with last fixture and revision history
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
PASS: criterion generation, keyboard navigation, shared custom editing, approval, rejection, v9 save/reopen, history, approved-only exports, stale revision and mobile recheck
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v9 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
PASS: hosted Test Case Studio reads approved test coverage
PASS: hosted impact preview and map preserve project history
PASS: production Studio renders linked criterion and approved final brief
PASS: production DOCX download and traceability matrix
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
> node document-offline.mjs
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
