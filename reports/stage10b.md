# Stage 10B · Intelligent clarifications

Local verification from 7d2c232 on upgrade/briefready-v2. Main stays at
921f6b7. No new schema, endpoint, provider, dependency or model artifact.

## Priority and scope

The browser evaluates each existing question once. It combines direct links
with requirements referenced by linked gaps and removes duplicates. Resolved
gaps provide context only. Starting at these requirements, the shared trace
index walks current approved relationships in the impact direction. Additional
requirements exclude the starting set. A visited set prevents double counting
in cycles. Stale or unapproved relationships do not contribute.

Apply the first matching level and preserve the original order within each
level. Counts use question status across the whole current brief, independent
of filters, drafts, deferrals and the number of past revisions.

| Level | Evidence |
| --- | --- |
| High | A linked open gap is high severity or contradictory, an active conflict finding or approved conflict relationship touches a related requirement, or at least two additional requirements are reachable |
| Medium | A linked open gap is medium severity, multiple requirements share the question, one additional requirement is reachable, or a related requirement has an active quality finding beyond missing approved criteria |
| Low | No higher rule applies. Missing approved criteria alone is insufficient to raise every question |

Priorities are review hints based on the current project. An answered
question can still carry a priority when revisited. Deferred questions stay
open. Absence of links or findings can understate impact. Priorities are
neither historical assessments nor business commitments.

## Draft safety

Local English patterns select editable prompts from the question, gap
descriptions, linked text and quality rules. These templates do not supply
unverified thresholds, roles or policies. They may miss specialized terms
and cannot check whether the completed answer is correct. An example can
only be inserted in an empty field. Both editors and the shared request
handler guard against leftover ⟦ ⟧ markers. These two characters are
reserved in new answers. Hidden drafts block bulk submission until visible.

Project version 6 already stores drafts as strings and deferrals as null.
Saving does not confirm either. Only explicit submission uses the existing
clarification request and revision logic. No new approval, automatic answer
or inferred requirement is recorded. Navigation resolves stable UUIDs to the
active review selection and exact cockpit display ID. The original answer,
source and revision records remain authoritative. Filters are temporary.

## Local verification

- Domain fixtures cover all priority levels, stable ordering, shared and
  gap-only links, dismissed findings, revision changes, template selection,
  incomplete markers and save/reopen. Trace fixtures exercise pending,
  approved, cyclic, conflicting and stale relationships.
- Chrome covers keyboard selection, empty filters, placeholder blocking in
  both editors, custom text, hidden draft protection, deferral and resumption,
  linked navigation and 820, 390 and 320 pixel layouts. The request counter
  stays unchanged through guidance and navigation.
- The regression workflow submits a custom answer and revises it, checks
  both history entries, deferred state, approval handling, exports, migration
  and reopening. Hosted verification uses a local production build and
  synthetic access. Provider flows use an injected offline test double.
- Local screenshots are in frontend/screenshots/guidance.png,
  guidance-mobile.png and clarifications.png. No physical device or manual
  screen-reader certification. No live Gemini, training, push or deployment.

The initial full browser check expected the first analysis display ID
after replacement. The corrected test verifies REQ-003 for the first
analysis and REQ-008 for the second, both linked to source REQ-003.
The UI identifies the source ID when the two differ. The full suite
passed on rerun. Selected output follows.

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
============================= 108 passed in 8.02s =============================
PASS: local suggestions, gap severity, shared and indirect links, active and dismissed findings, priority order, revisions and draft round trip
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
✓ 1777 modules transformed.
dist/assets/index-CYxfPUu7.css                                   31.29 kB │ gzip:   8.01 kB
dist/assets/index-BbjsitKi.js                                   354.29 kB │ gzip: 112.41 kB
✓ built in 5.11s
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
PASS: production hosted v2 migration and populated v6 project round trip
PASS: hosted suggestion saved as draft only, unchanged brief and history
PASS: hosted cockpit follows approved criterion and test pins
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: standalone production classifier authorized, active project and history unchanged
PASS: production same-origin access challenge, rejection, unlock and reload
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
