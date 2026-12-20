# Stage 10A · Quality cockpit

Local verification on upgrade/briefready-v2 from 0fff0b0. Main is 921f6b7.
The implementation adds a read-only projection of the confirmed project
state plus an explicit action to dismiss or restore a suggestion. There is
no request to the API, classifier or generative provider from the cockpit.
No dependency, backend contract or model changes were required.

## How to read the counts

Bars display the numerator divided by the stated denominator. There is no
aggregate score. The normal denominator is all current requirements, with
each UUID counted once per measure. Filters narrow the list only. Select
a card to reset filters and see its definition. A zero denominator displays
“Not applicable”. An empty project shows guidance instead of measurements.

| Measure | Numerator | Denominator |
| --- | --- | --- |
| Clarity flags | At least one active subjective, actor, action or compound suggestion | Current requirements |
| Testability flags | Active missing target or missing approved criterion suggestion | Current requirements |
| Source matched | Nonempty excerpt found in submitted description after lowercasing and collapsing whitespace | Current requirements |
| Open questions | Questions in open state, counted once even with multiple links | All current clarification questions |
| Model differences | Saved ML and Gemini categories differ, independent of user overrides | Requirements with both predictions, excluding simulated suggestions |
| Human reviewed | Current review state is reviewed or approved | Current requirements |
| Approved | Current review state is approved | Current requirements |
| Test coverage | One or more current approved criteria and a current approved test for every such criterion | Current requirements |

Draft answers and corrections do not alter counts. The question list
resolves both direct requirement IDs and links through gaps. Unlinked open
questions appear separately. A count of missing evidence describes the
project file only. A source match cannot establish the correctness of the
link. Approved test coverage is independent of test execution or success.

## Rules and scope

- Local English patterns flag subjective terms, broad actions or fragments,
  missing actors and conjunctions with a second possible action. Review the
  matched wording in context. Imperative and passive forms can be valid.
- Performance, availability and scalability categories or explicit quality
  cues trigger a search for a numeric value with a known unit. Examples
  include 300 ms, 99.95% and 500 concurrent users. The check cannot tell
  whether a number is the right target. Spelled-out numbers and unfamiliar
  units may be missed. It checks the requirement itself, even when a
  separate answer supplies extra detail.
- Compare every unordered pair in the current brief (at most 4,950 pairs).
  Duplicate candidates match after normalizing case, spaces, terminal
  punctuation and shall/must. Other pairs with matching wording after
  removing negation and masking numbers or comparison phrases prompt
  review for different constraints. These checks cannot resolve paraphrases,
  incompatible units, overlapping conditions or semantic equivalence.
- Missing or unmatched excerpts and absent current approved criteria get
  separate guidance. Draft, rejected or stale evidence gives no coverage.
  Criterion and test editing remain domain operations.

## Persistence and verification

Version 6 adds dismissal records with a rule and one or two UUID/version
pairs. Pair ordering is canonical. The browser validates links against
version lifetimes in history, including whether paired versions coexisted.
Old pins remain inert on revision, restoration or replacement. A review
decision alone keeps the version. Undo removes the matching dismissal.
This is a reversible project preference, with no new approval or history
event. Files are user-supplied and cannot authenticate decisions. At most
10,000 dismissals fit the schema, subject to the existing 4 MiB file cap.
Versions 1–5 receive an empty list. Findings and counts are recomputed.

The fixtures include positive and negative language examples, pair symmetry,
source mismatches, approvals, questions, coverage, revision invalidation,
invalid references, migrations and project round trips. Chrome checks cover
empty state, keyboard operation, accessible names, all eight measures,
filters, save/reopen, restore, project isolation and widths of 320, 390 and
820 pixels. Screenshots are local in frontend/screenshots/cockpit.png and
cockpit-mobile.png. Manual assistive technology and physical device testing
remain unverified. Hosted tests use a local production build with simulated
access controls. Mock-provider checks run offline. No deployment.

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
============================= 108 passed in 7.83s =============================
PASS: quality positive and negative rules, source, coverage, questions, revision and pair pins, rejected imports, v5 migration and v6 reopening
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
✓ 1775 modules transformed.
dist/assets/index-pVWzN2RA.css                                   29.70 kB │ gzip:   7.65 kB
dist/assets/index-3Y77R7vh.js                                   346.13 kB │ gzip: 109.67 kB
✓ built in 4.68s
> test
> node smoke.mjs --screenshots
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: classifier parity with API, keyboard, samples, duplicates, summaries, filters, clipboard and CSV, limits, errors, cancellation, mobile and Stage 7 comparisons
PASS: eight cockpit controls, no comparison state, filters, keyboard dismissal, project isolation, save/reopen, restore and 820/390/320 layouts
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v6 project round trip
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
