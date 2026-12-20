# Stage 11 · Interactive requirement map

Local checkpoint on upgrade/briefready-v2 from 9805498. Main stays at
921f6b7. No schema, model, API, package or lockfile changes.

## Workspace and interaction

Workspace reads the same quality rows as Quality cockpit. Open questions
count current unanswered questions once. Awaiting review counts current
requirements with pending human review. Without test coverage counts
requirements that lack a current approved criterion or lack an approved
test for any such criterion. These are independent counts. Test execution
and a composite readiness score are outside this view. Links open the
corresponding question or cockpit filters.

The map projects the trace index and version timeline onto the current
requirement UUIDs. Each card shows its display ID, a short preview, category
and review state. The inspector shows the full wording, revision, excerpt,
relationships and navigation to the matching requirement, linked questions
and criteria. List provides the same selection and editing actions with
full text and directional labels. Search and filters limit the displayed
nodes. A line requires both endpoints to be visible. The inspector can
navigate to a related requirement outside the current search.

## Link decisions and layout

- Use the editor to name a source, target, type and reason. Existing domain
  operations validate current pins, duplicates, self-links and history.
  Suggestions in saved projects retain their origin. No relationships are
  inferred. Saving or editing creates a pending revision. Reviewing and
  confirming are distinct. Confirming never approves a requirement.
- For A depends on B or A refines B the arrow points to B. A change to B
  can affect A. Conflicts point both ways. Only current approved edges drive
  the existing trace traversal. Pending and reviewed lines are dashed.
  Rejected and stale records remain inspectable without active lines.
  Rechecking a stale link requires explicit acknowledgement of both current
  revisions and a new decision. Project history includes edit and decision
  events, their endpoint revisions, origin and rationale.
- Native HTML controls, SVG, pointer events and scrolling use the existing
  React toolchain. Iterative breadth-first placement groups connected nodes
  without recursion. All components and isolated nodes receive positions.
  Type and direction control connector ports. The layout is deterministic
  but dense paths can overlap. More than 150 visible edges restricts the
  drawing to the selected node's connections. List preserves the full set.
  Fit can make large maps too small for reading. Zoom, filters and List are
  available. Zoom and layout are local view state. There is no impact
  simulation, automatic link generation or persisted manual positioning.

## Verification

Graph fixtures cover direction, reciprocal conflicts, cycles, filtering,
proposed versus confirmed links, rejected and stale exclusions and
round trips. Synthetic layout checks exercise 100 nodes, 300 links and
one, two, three and ten columns, checking coordinates and all three
connector types. This is a geometry check, not a browser load benchmark.

Chrome checks include the empty state, workspace shortcuts, explicit link
creation and editing, duplicate and self-link rejection, reviewing, rejecting,
reopening and confirming, keyboard selection and panning, mouse dragging,
fit, reset, list parity, search, filters, navigation, source evidence,
project reopening, stale rechecks and responsive overflow at 820, 390
and 320 pixels. A mobile screenshot exposed an outer connector being
clipped. Routing is now constrained to the available gutter. Screenshots
are local in frontend/screenshots/map.png and map-mobile.png. No manual
screen reader or physical device certification. Hosted checks use the
local production build and simulated access. No credentials, live Gemini,
training, installation, push or deployment.

Selected regression output follows.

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
============================= 108 passed in 8.57s =============================
PASS: map direction, suggestion states, cycle, symmetric conflicts, filters, excluded stale/rejected links, reopening, 100 nodes and 300 routed edges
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
✓ 1785 modules transformed.
dist/assets/index-j_fjhdvP.css                                   37.54 kB │ gzip:   9.45 kB
dist/assets/index-BPIGv6oO.js                                   392.51 kB │ gzip: 123.73 kB
✓ built in 5.06s
> test
> node smoke.mjs --map --screenshots
PASS: readiness links, isolated nodes, link validation, direction, edit/review, cycles, map/list, keyboard pan, zoom/fit/reset, navigation, history, reopening, stale repair, mobile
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
