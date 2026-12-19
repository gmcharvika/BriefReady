# BriefReady 2.0 roadmap

Keep the verified 1.x application on `main` at `921f6b7` while developing on
`upgrade/briefready-v2`. Ship small, independently tested modules. Preserve
offline workflows, source evidence, unresolved questions and the distinction
between predictions, user corrections and human approval.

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
