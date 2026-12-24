# BriefReady 2.0 roadmap

Keep the verified 1.x application on `main` at `921f6b7` while developing on
`upgrade/briefready-v2`. Ship small, independently tested modules. Preserve
offline workflows, source evidence, unresolved questions and the distinction
between predictions, user corrections and human approval.

## Completed milestones

- **7A–7B** Conventional experiments closed. Keep the original classifier.
  Preserve the [comparison](experiments/stage7a/README.md) and
  [error analysis](experiments/stage7b/README.md) in Model Lab.
- **8A** A versioned project envelope now holds the editor, API brief, original
  evidence, requirement UUIDs and display IDs, review states, answer history,
  resolved gaps and pending edits. The existing API remains stateless.
- **8B** Open **Project files** in the sidebar to start, save or reopen a
  project. Keep the downloaded `.briefready.json` file to resume later.
  These files contain plain text and may include sensitive project content.
  No automatic storage is enabled. Final brief exports remain separate.
- **8C** Project history records requirement versions, confirmed changes and
  version-specific human decisions. Filter the timeline, compare wording,
  categories and answers, and preview a restoration before creating a new
  version. Version 2 files preserve history. Version 1 opens as imported state.
- **8D** Version 3 project history stores acceptance criteria, Given/When/Then
  cases, execution evidence, typed relationships and proposed changes. Version
  1 and 2 files migrate in memory. Reviews and links pin exact revisions.
- **8E** Shared domain operations validate edits and reviews, reopen affected
  decisions, flag stale records and calculate dependency paths and coverage.
  See the [implementation notes](STAGE8_DESIGN.md#stages-8d-and-8e) and
  [local regression evidence](reports/stage8de.md).
- **9A** Guided discovery is optional alongside direct input. Seven question
  groups lead to an editable review. Suggestions and examples stay local.
  Version 4 files save both drafts, the current step, manual edits and the
  source of new analyses. Versions 1 through 3 migrate in memory. See the
  [verification record](reports/stage9a.md).
- **9B** Import a PDF, DOCX or UTF-8 TXT file in the browser. Review the
  original extraction, edit the preview and confirm before sending text.
  Version 5 keeps the source and submitted description in history. Older
  files migrate without inventing document sources. See the
  [limits and verification record](reports/stage9b.md).
- **9C** Classifier predicts one category per statement with the saved model.
  Review, filter, copy or export up to 50 predictions independently of the
  project. Model Lab separates Stage 7 validation from the historical test.
  See the [verification record](reports/stage9c.md).
- **10A** Quality cockpit derives eight interactive counts from the current
  brief and its linked evidence. Local suggestions explain wording, targets,
  possible duplicates and conflicts, excerpts and criteria. Version 6 saves
  reversible dismissals against exact requirement revisions. See the
  [rules, denominators and verification](reports/stage10a.md).
- **10B** Clarifications ranks existing questions using current gaps, approved
  links and active quality suggestions. Filter by priority or answer status,
  inspect related requirements, edit an optional starting point or decide
  later. Version 6 keeps drafts separate from submitted answers. See the
  [priority rules and verification](reports/stage10b.md).
- **10C** Acceptance criteria supports local source-based and custom drafts,
  shared links, explicit decisions and stale revision review. Version 7
  records confirmed answer IDs within pinned requirement revisions. Only
  current approved criteria enter approved-content reports. See the [verification
  record](reports/stage10c.md).
- **11** Workspace links to outstanding questions, human reviews and test
  coverage. Requirement map and List share the same recorded relationships.
  Create, review, confirm, reject, edit and recheck versioned links. See
  the [interaction guide and verification](reports/stage11.md).
- **12** Impact analyzer compares wording, follows confirmed dependency paths
  and highlights them on the map. Version 8 preserves proposal revisions,
  discard decisions and explicit applications. See the [offline verification
  and limitations](reports/stage12.md).

- **13** Test Case Studio links versioned scenarios to criteria and requirements.
  Review designs, inspect coverage and export filtered CSV or Markdown.
  See [verification and limitations](reports/stage13.md).
- **14** The interactive traceability matrix links sources, classification,
  clarifications, designs and relationships. Final brief prepares a configurable
  software requirements specification with draft and approved-content views.
  Project version 9 retains report settings. See [verification and export
  boundaries](reports/stage14.md).
- **15** Grouped navigation, optional screen guidance, glossary, next actions
  and keyboard project search now span all 13 views. Project version 9 and
  API contracts are unchanged. See the [usability audit](reports/stage15.md).

Project files support up to 4 MiB. Treat imported decisions as user-supplied.
The UI supports requirement, criterion, relationship and proposal decisions.
Test design is editable in the Studio. Recording execution results remains a
domain API operation.

**16A** [Local release audit, commands and walkthrough](reports/stage16a.md)
completed with a [sample library project](examples/library.briefready.json).
Keep remote release on hold pending separate approval and the open checks below.

**16B paused at `4a56886` on `upgrade/briefready-v2`.** The Little Oven
comparison is local only. Preserve the ignored `frontend/screenshots/stage16b/`
folder on this machine. It contains the exact input and manual baseline
(`baseline.json`), `offline-replay.json`, the `browser.mjs` and `gate.py`
harness, and synthetic transport evidence in `mock.json`, `quota.json` and
`redirect.json`. These files are outside Git and will not follow a fresh clone.

The saved pipeline matched Stage 16A. Offline replay reproduced seven Functional
requirements, zero disagreements and one question. All seven were ML-only
and need review. Agreement does not measure accuracy. Live mode was disabled.
Mock SDK checks for success, HTTP 429 and HTTP 307 each recorded one transport
attempt. No live call was made. No billing or free quota was verified.

**Next after explicit resumption** Complete the isolated offline and mock
browser rehearsal with permission for local Windows socket creation. Verify
confirmation, duplicate submission blocking and cleanup. Keep live access
blocked pending separate explicit approval for one analysis of the exact
baseline, with no retries, redirects, paid fallback or live clarifications.

## Product plan

1. **Classification.** Compare improved ML classifiers on project-disjoint
   training folds. Keep production replacement behind a separate review.
   Offer standalone requirement classification with clear model limitations.
2. **Shared project model.** Version projects, sources, requirement IDs,
   relationships, answers, decisions, acceptance criteria and tests. Build
   saving, reopening, revision history and before-and-after comparisons on
   this model. Test round trips and migrations before adding more views.
3. **Discovery and intake.** Guide idea discovery with selectable and custom
   answers. Add bounded PDF, DOCX and TXT uploads with extraction previews,
   editable text and source references before analysis.
4. **Quality and readiness.** Detect ambiguity and quality issues with
   explanations. Prioritize contextual questions by impact. Offer editable
   suggested answers and measurable acceptance criteria. Show readiness,
   blockers and unresolved items with transparent counts on a dashboard.
5. **Relationships and impact.** Build an interactive requirement relationship
   map and an accessible list alternative. Preview direct and downstream
   effects in what-if scenarios before applying changes to a revision.
6. **Verification and delivery.** Generate reviewable Given/When/Then cases
   in Test Case Studio. Link sources, requirements, criteria and tests in a
   traceability matrix. Generate professional SRS documents and exports from
   the same revision, including unresolved items and missing coverage.
7. **Release.** Verify data recovery, accessibility, performance, authentication,
   quotas, file handling, privacy, Linux packaging and rollback before final
   deployment and security verification.

Across every stage, retain BriefReady's original responsive Atelier design.
Provide optional beginner Guide Mode, contextual tooltips, an in-app glossary,
keyboard support, reduced motion, purposeful animations and accurate processing
feedback. Test error and cancellation paths alongside successful workflows.

Exclude collaboration systems, website benchmarking and mutual client-developer
sign-off. Keep the design independent of teammates' applications.

## Final release verification checklist

- [x] Test document intake with a real password-protected encrypted PDF fixture
  in the offline build and hosted configuration. Verify actionable rejection,
  no partial import, no upload or analysis, preservation of the prior preview
  and successful retry with a supported unencrypted file.
- [x] Render draft, approved and long exports in Microsoft Word. Verify
  editable text, table presence, page boundaries and approved exclusions.
- [ ] Visually review table formatting, special characters and pagination
  on target printers and repeat in LibreOffice.
- [ ] Complete screen-reader, high-contrast, touch and zoom testing on target
  browsers and devices. Include narrow screens and keyboard-only dialogs.
- [ ] Verify large-project performance and recovery, hosted access and quotas,
  privacy, Linux packaging, rollback and the final security review. Obtain
  separate authorization before deployment.
