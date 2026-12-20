# Stage 15 · Atelier product experience

Local checkpoint from `094d506` on `upgrade/briefready-v2`. Main stays at
`921f6b7`. No new packages, project schema changes, API changes, model work,
live provider requests, credential use, deployment or remote writes.

## Interaction decisions

- The previous single list of thirteen pages put delivery tools below the
  fold. Four labelled groups follow the working sequence. A desktop sidebar
  becomes a two-column tablet menu or one-column narrow menu. Long menus
  and wide data tables scroll within their own areas. Skip to content moves
  past the navigation. The active view is named on the main landmark.
- Search, Guide mode and Glossary occupy the same controls on every page.
  Guide mode starts off and lasts for the session. Tips adapt to the page
  and intake method. Help controls stay out of print. Editable samples
  return focus to the description and require explicit analysis.
- The next action starts with an open question that has not been deferred.
  It then checks pending human review, missing approved criteria, incomplete
  design coverage, deferred questions and remaining approvals before
  suggesting a report review. It navigates without submitting decisions.
- Search indexes the direct draft, current requirement evidence, questions,
  designs, links, active proposals and history summaries locally. Matching
  label prefixes take precedence over substrings so Q-002 opens the question
  ahead of REQ-002. Longer result sets render in batches. Keyboard users
  can open the native dialog with Ctrl+K or Command+K, move with arrows,
  select with Enter and return with Escape. Commands reuse project handlers.
  The search is a literal lookup. It is not a semantic search or a full-text
  index of uploaded files. An unsaved impact draft takes priority when the
  analyzer is opened.
- The initial visual review found inconsistent page heading sizes, long
  navigation and limited context for unfilled fields. Shared styles now
  align headings, spacing, keyboard focus, control sizing and feedback.
  Processing uses existing request state and an optional spinner. Input
  guidance identifies missing names, short descriptions and service access.

## Audit and evidence

Reviewed existing screenshots across all pages. The integrated Chrome audit
uses one synthetic local analysis with saved linked records. It checks all
13 pages at 1440 × 960, 820 × 1050 and 390 × 844. The first mobile pass
revealed a sticky matrix header over the open menu and focus scrolling partway
down a new page. Corrected stacking and focus scrolling. Regression assertions
check the hit target, visible menu toggle, focus on main, scroll origin,
viewport width, button labelling basics and reduced motion. The search and
guide checks compare project downloads before and after navigation.

The contrast sampler checks rendered text against known opaque backgrounds
using relative luminance, 4.5 for regular text and 3 for large text. The
sample count includes repeated controls at different widths. Disabled
controls, gradients, translucent backgrounds, image content, focus rings and
native widgets need manual evaluation. This is not an accessibility certification.

Essential local evidence in the ignored `frontend/screenshots/` directory
consists of compact overviews `atelier-before.png`, `atelier-1440.png`,
`atelier-820.png` and `atelier-390.png`. Reproduce the three integrated
views with `npm.cmd test -- --experience` from `frontend`. Other smoke runs
did not request screenshots.

## Release work

Check physical touch devices, browser zoom, forced colors and screen readers.
Validate a real password-encrypted PDF in offline and hosted intake and
render editable DOCX files in Microsoft Word. Cross-check other readers,
large histories, recovery, hosted quotas and access, security, Linux
packaging and rollback before release. Deployment requires separate approval.

## Selected verification output

Full regression, hosted and document runs completed successfully. The production build, lint and formatting checks passed.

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
============================= 108 passed in 5.41s =============================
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
> lint
> eslint src
> build
> tsc --noEmit && vite build
vite v7.3.2 building client environment for production...
✓ 1844 modules transformed.
dist/assets/index-BzfB5aGi.css                                   48.34 kB │ gzip:  11.80 kB
dist/assets/index-native-DZ6KSrlS.js                            171.75 kB │ gzip:  75.17 kB
dist/assets/index-BC_6abIQ.js                                   452.83 kB │ gzip: 142.35 kB
✓ built in 4.29s
> test
> node smoke.mjs --experience
PASS: 13 views at 1440px, focus, accessible button names, reduced motion, page overflow
PASS: 13 views at 820px, focus, accessible button names, reduced motion, page overflow
PASS: 13 views at 390px, focus, accessible button names, reduced motion, page overflow
Text contrast samples 4013 issues []
PASS: keyboard search, glossary, same-page targeting, recommendations, editable sample and project isolation
> test
> node smoke.mjs
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons
PASS: eight cockpit controls, no comparison state, filters, keyboard dismissal, project isolation, save/reopen, restore and 820/390/320 layouts
PASS: priorities, suggestion and custom edit, both submission guards, requirement and quality navigation, deferral, filters and mobile
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --report
PASS: matrix filters, navigation, escaped downloads, approved exclusions, DOCX XML, settings persistence, mobile and 22 printed pages with last fixture and revision history
> test
> node smoke.mjs --cases
PASS: Studio creation, keyboard, approvals, rejection, filtered downloads, mobile, stale repair, history, reopen, map, cockpit and impact links
> test
> node smoke.mjs --impact
PASS: Chrome proposal isolation, deletion preview, path highlights, draft retention, revision, mobile, cancel, apply and reopen
> test
> node smoke.mjs --map
PASS: readiness links, isolated nodes, link validation, direction, edit/review, cycles, map/list, keyboard pan, zoom/fit/reset, navigation, history, reopening, stale repair, mobile
> test
> node smoke.mjs --criteria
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
