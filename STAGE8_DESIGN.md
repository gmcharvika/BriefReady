# Stage 8 proposal · Versioned project data

Design only. The first milestone is a reliable save, reopen, revise and
compare cycle. Existing hosted and local behavior stays intact.

## Starting point

`src/briefready/schemas.py` defines a stateless BriefResponse. The hybrid
engine assigns a brief ID and preserves requirement IDs through clarification.
`frontend/src/api.ts` sends the current brief, history and new changes back.
`frontend/src/main.tsx` holds the initial brief, review and approval ID lists
and unsent notes in memory. Its change check compares requirement and linked
question content. A saved API response alone would omit user workspace state.

## Proposed project file

Use a versioned JSON envelope with schemaVersion, projectId, title, timestamps,
headRevisionId, immutable sources, versioned entities, project revisions and
separate draft state. Define one JSON Schema with generated TypeScript types
and validated Python equivalents. Check both against shared fixtures.

| Record | Identity, contents and invariants |
|---|---|
| Source | Immutable source ID, original description or extracted text, source name, optional page and span. Preserve the original excerpt even when wording changes. |
| Requirement | Stable UUID scoped to project, immutable display alias such as REQ-003, and mapping from brief ID plus API item ID. Never reuse deleted IDs or match by array position. Archive removals and link splits or merges explicitly. |
| Revision | Immutable revision ID, parent ID, timestamp, reason and references to exact entity versions. Share unchanged versions. Save edits atomically. Restore an old revision by creating a new head. |
| Category | Store ML label and artifact version, Gemini suggestion and model or simulated suggestion separately, plus agreement and dated human correction events with reasons. Record effective category and its source. Preserve missing provenance as unknown. |
| Clarification | Stable question and gap IDs, versioned text, links to affected requirements and append-only answers with supersession. Distinguish skipped, open, answered and resolved. Keep drafts separate from submitted answers. |
| Human review | Record pending, reviewed, approved or changes requested against a specific requirement version and linked evidence. Log withdrawal. Reopen review after material changes to wording, category, answers or criteria. Model agreement never grants approval. |
| Acceptance criteria and tests | Give each criterion a stable ID, condition, expected result and optional threshold and units. Link versioned Given/When/Then test cases to criteria and requirements many-to-many. Separate proposed, reviewed and executed outcomes. |
| Relationships | Typed directed edges with stable ID, source, target, rationale and status. Examples include depends-on, refines and conflicts-with. Validate endpoints and duplicates. Traverse conflicts symmetrically. |

## Persistence and compatibility

Start with explicit local Save As and Open for portable project JSON. Offer an
opt-in IndexedDB recovery copy per project after consent, with clear deletion
and storage-failure handling. Never serialize access codes, credentials or raw
provider logs. Warn that files contain project text. Check size, schema,
unique IDs, references and revision ancestry before replacing the workspace.
Migrate older versions on a copy, preserve the original and reject unsupported
future versions safely. On a stale head offer Save As instead of overwriting.

Keep the four existing endpoints and payloads unchanged. An adapter imports
legacy BriefResponse as revision one with unknown review state mapped to
pending. Preserve original API IDs for round trips. Project only the current
brief into the existing ClarifyRequest including confirmed answer history.
Enforce current API limits without silently dropping history. Validate the
response against the submitted head and IDs before appending a revision.
Never infer a live request on reopen. Imported provenance is user-supplied.

## Consumers and verification

- The map and accessible list read the same active edge set. What-if previews
  overlay a proposed diff on a pinned revision, follow reverse dependencies
  with a visited set, and explain each affected path. Mark linked criteria,
  tests and dependent reviews stale. Commit only on explicit apply and record
  before/after versions, impact paths and outstanding review tasks.
- Test Case Studio and the traceability matrix join source → requirement →
  criterion → test by ID. Surface missing coverage. Generate SRS documents from
  one pinned revision including unresolved gaps, approvals and change history.
- Gate implementation on round-trip equality, deterministic migration,
  malformed-file rejection, stable IDs after reorder and revision, answer
  supersession, approval invalidation, cycle-safe impact, preview cancellation,
  stale-response rejection and unchanged legacy API fixtures.
