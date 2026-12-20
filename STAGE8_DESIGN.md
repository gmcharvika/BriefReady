# Stage 8 proposal · Versioned project data

The original proposal follows. See [Stages 8D and 8E](#stages-8d-and-8e) for implementation details.

The first milestone is a reliable save, reopen, revise and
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

## Stages 8D and 8E

The browser owns portable project state. The Pydantic models in
`scripts/project_schema.py` generate the closed JSON Schema and TypeScript
types. The browser checks structure, then replays the history to validate
cross-record rules. Python model validation alone checks shape. The existing
brief endpoints, classifier, credential handling and final export formats
remain unchanged.

### Writing and reading records

- Use `createEntity` in `frontend/src/project.ts` with an origin, requirement
  pins, typed content and a reason. The returned project's last event contains
  the allocated UUID. Its event ID is the version ID. All origins (user,
  suggestion, import) start pending. Approval requires an explicit review.
- Use `editEntity` with the same UUID, previous version ID, replacement links
  and content, origin and reason. Relinking follows the same rules as editing.
  A successful edit keeps earlier versions and starts a fresh review. Use
  `reviewEntity` for reviewed, approved, rejected or withdrawn (pending)
  decisions. Rejected edges leave the active graph. Use `recordTestResult`
  for evidence of an approved test's passed, failed or blocked outcome.
  Past runs remain in history. The index exposes the latest run per current
  version. BriefReady does not run the tests.
- Each operation returns a replacement project. Publish it only against the
  same workspace object, as in the restore flow. A failed operation leaves
  the original project intact. Names, excerpts, rationale, results and all
  other project text remain subject to the file size and credential checks.
- `traceIndex(project, head)` in `frontend/src/trace.ts` reconstructs any
  recorded head. Links pair a UUID with the content event ID, independent of
  requirement order and later reviews. Staleness is derived from history.
  A stale record retains its historical review for inspection. It cannot
  count toward coverage, participate in traversal, be reviewed or receive a
  result. Edit with fresh pins and review again to reactivate it.
- A test can span several criteria and requirements. Every linked criterion
  must share a requirement with the test, and every test requirement needs
  a matching criterion. All linked criteria must be current and approved
  before the test can be approved. Threshold and units are optional text.
  Units require a threshold. No unit conversion or numeric comparison runs.

### Dependencies and impact

The ordered requirement pins on a relationship mean source then target.
For A depends-on B or A refines B, a change to B reaches A. Conflicts run
both ways. Self-links and duplicate active or pending edges of the same type
are rejected. Only current approved edges drive traversal. Breadth-first
traversal visits each UUID once and retains one shortest predecessor path
with exact edge versions. It terminates on cycles.

Call `previewImpact(project, uuid, head)` to see the paths, reviews to reopen
and affected records without editing the project. A stored proposal captures
one root requirement pin, proposed text, rationale and the parent head.
Replay the preview at that baseline to recover its original dependencies.
Approving a proposal records a decision only. Applying arbitrary proposed
text, comparing alternative scenarios and showing the graph remain future work.

A requirement change or restore traverses the previous graph before retiring
edges with revised endpoints. Affected requirement reviews reopen atomically.
Linked criteria and tests become stale, including tests indirectly linked
through a shared criterion. Adding or withdrawing approved criteria reopens
affected reviews. Changing an approved criterion also retires tests pinned to
the superseded version. A change to requirement versions, approved edges or
approved criteria conservatively retires proposal baselines across the project.
The requirement history screen shows review changes. Other trace events are
available through the domain API and saved history.

`coverage(project, head)` joins source excerpts, requirement identities,
review states, approved criteria and approved tests. A requirement has design
coverage when it has at least one current approved criterion and each such
criterion has an approved test for that requirement. Execution success and
requirement approval are separate signals. Missing or stale links cannot
supply coverage.

### Compatibility and limits

Version 1 opens with a single imported snapshot when analyzed. Version 2
events gain a null change field. Both migrations operate in memory and enforce
the same 4 MiB limit as new files. No missing history or test results are
inferred. A fresh analysis archives earlier requirements and their links,
including when API aliases recur. Clarification rejects disappearing
requirements. There is no individual deletion, split or merge command yet.
Links to missing or archived requirements are rejected. Earlier heads remain
queryable. The format provides structural consistency without authenticating
imported authorship. Large histories replay synchronously. Performance at
the maximum file size still needs dedicated measurement.
