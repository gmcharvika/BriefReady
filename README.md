# BriefReady

**Local release candidate** - [Start offline, open the library demo and review remaining release checks](reports/stage16a.md#start-locally).

Converts unstructured software project descriptions into structured, reviewable 12-class software requirements by combining **Gemini structured extraction** with an **independent Promise+ ML classifier** inside a modular FastAPI backend.

> **Scope:** Local Atelier workspace, FastAPI backend and trained Promise+ classifier. Stage 5E verified one isolated live analysis. The browser tests use offline providers.

## Repository Layout

```text
frontend/                       # React, TypeScript & Vite workspace
  src/                          # Typed API client, pages and Atelier styles
  public/                       # Original BriefReady mark and folio illustration
  smoke.mjs                     # Offline integration test with installed Chrome
data/
  ATTRIBUTION.md                # CC BY 4.0 attribution & checksums for Promise+
  raw/Promise+.arff             # Unmodified raw dataset (Zenodo record 12805484)
  processed/                    # Clean CSV, excluded rows, split assignments
models/
  briefready_pipeline.joblib    # Fitted TF-IDF + LinearSVC pipeline (unmodified)
  model_metadata.json           # Labels, deps, checksums, methodology, metrics
notebooks/
  01_dataset_inspection_and_preprocessing.ipynb
  02_model_training_and_evaluation.ipynb
reports/
  dataset_audit.{md,json}       # Stage 1 audit & Table 2 comparison
  model_evaluation.{md,json}    # Stage 2 nested CV & held-out test metrics
  figures/                      # Class distribution, CV comparison, confusion matrix
scripts/
  test_offline.py               # Isolated full test suite
  run_stage1_audit.py           # Stage 1 read-only audit runner
  run_stage2.py                 # Stage 2 training/evaluation runner
  build_notebooks.py            # Generates & executes Stage 2 notebooks
  verify_gemini_api.py          # Stage 3A single minimal Gemini connectivity check
src/briefready/
  arff_parser.py                # Strict stdlib ARFF parser
  audit.py                      # Stage 1 dataset audit logic
  preprocess.py                 # Stage 2 deduplication & conflict exclusion
  modeling.py                   # Project-disjoint split, nested CV, predict helper
  config.py                     # Server-side .env settings (secrets masked)
  schemas.py                    # Pydantic request, response & Gemini schemas
  services/
    classifier.py               # Singleton joblib pipeline loader
    gemini_service.py           # Single-attempt Gemini client + labeled demo mode
    hybrid_engine.py            # Option B hybrid workflow orchestrator
  api/
    app.py                      # FastAPI app factory & endpoints
tests/
  test_arff_parser.py           # Stage 1 parser tests
  test_stage2_pipeline.py       # Stage 2 preprocessing, leakage & reload tests
  test_api_backend.py           # Stage 3B mocked Gemini & FastAPI tests
.env.example                    # Secret-free configuration template
requirements-runtime.txt        # Minimal backend deployment dependencies
requirements-train.txt          # Training, plotting & notebook dependencies
requirements-dev.txt            # Testing dependencies (pytest, httpx)
requirements.txt                # Runtime entry for hosting
requirements-full.txt           # Combined dev environment
```

## Setup

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-full.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Use a 64-bit Python 3.13 interpreter (verified locally on 3.13.17). For inference alone install `requirements-runtime.txt`. The root `requirements.txt` includes only this file. Run `python -m pip check` inside the active environment. The dataset and trained pipeline are tracked. No download, training or notebook run is required after cloning.

On Linux or macOS, start at the repository root with Python 3.13, Node 24 and npm 11 installed.

```sh
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-full.txt
python -m pip check
npm --prefix frontend ci
python -B scripts/test_offline.py
python -m uvicorn briefready.api.app:create_app --factory --app-dir src --host 127.0.0.1 --port 8000
```

In another terminal run `npm --prefix frontend run dev`. The Chrome scripts currently use Windows virtual environment paths. Linux installation remains to be verified.

## Hosted demo

See [the private demo runbook](HOSTING.md) for GitHub, Vercel Hobby, shared quotas, the Render fallback and pending Linux checks. Hosted deployments use the offline entry point in `api/backend.py`. Local live mode is separate.

## Start the FastAPI Backend Locally

```powershell
.\.venv\Scripts\python.exe -m uvicorn briefready.api.app:create_app --factory --app-dir src --host 127.0.0.1 --port 8000
```

Run from the repository root using the existing Python 3.13 virtual environment. The factory loads settings at startup. Importing the API module does not load credentials. Offline use requires no key.

Interactive documentation
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

## Start the Atelier frontend

Leave the backend running. From the repository root in a second PowerShell terminal, use Node.js 24 and npm 11. Run `npm.cmd ci` inside `frontend` on a fresh checkout before the first start.

```powershell
Set-Location frontend
npm.cmd run dev
```

Open [BriefReady](http://127.0.0.1:5173). The client uses `http://127.0.0.1:8000` by default. Set the public `VITE_API_BASE_URL` before starting the Vite development server for a different API origin. Production builds always use same-origin paths. Ensure the server allows the frontend origin. Never put credentials in Vite variables.

- `src/main.tsx` coordinates project state, navigation, confirmations and cancellation. `src/api.ts` maps the four existing endpoints. Requests are explicit and submissions are never automatically retried. Cancelling locally may leave work running on the server.
- `Workspace.tsx`, `Review.tsx` and `Questions.tsx` handle intake, classification and multi-round clarification. Demo suggestions are local rules. A correction changes the effective category. Approval is a separate local decision, cleared when the requirement changes. Project names and approvals are never sent to the API.
- `Document.tsx` exports the last submitted brief, including unresolved items, independently of review filters. JSON wraps the original response with `projectName`, `sessionApprovals` and `requirementRecords` (original and current requirements, linked questions, answers and review state). The final JSON is a report. Use Project files to save an editable workspace. Browser printing supports Save as PDF.
- `Lab.tsx` combines model metadata with the repository evaluation report bundled at build time. Rebuild when evaluation artifacts change.

### Finding your way around Atelier

The sidebar groups the 13 pages under Define, Specify & test, Review &
deliver and Model tools. On smaller screens use **Toggle navigation**.
Escape closes the menu. Use **Skip to content** to bypass the navigation.

**Guide mode** adds a short tip for the current screen. Switch it off at
any time. This preference lasts until reload and stays out of the project
file. **Glossary** looks up terms locally. Start in Workspace with an
editable sample to see what to enter. No sample starts analysis on its own.

Select **Search** or press Ctrl+K (Command+K on Mac) to open the command
palette. Type an ID, wording, question, source phrase, action or page name.
Use the arrow keys and Enter to open a result, or Escape to return. Search
includes active records and history summaries. It does not index raw files
or contact a service. The project file commands reuse the existing save
and open controls. The palette stays closed while another dialog is open.

Workspace recommends a next step from the current questions, review states,
criteria and design coverage. These links only navigate. Guide mode also
shows the recommendation on other pages when the destination differs.

### Guided discovery

Start in **Direct input** to write your own description or choose **Guided
discovery**. The two drafts share a project name and analysis mode.
Switching preserves both drafts. Choose a project type to see relevant
people and feature suggestions. Nothing is selected automatically. A change
of type keeps earlier selections visible so you can remove them yourself.

Use the suggestions, type your own answers or leave questions blank. Open
**Help and example** for ideas. Use **Back**, the **Your answers** list or
**Review now** to revisit answers and skip ahead. Each topic accepts 600
characters of custom text and up to six selections (one for project type).
The guide uses fixed local prompts. It makes no analysis requests.

Review the generated description and edit it before choosing **Analyze
Requirements**. If answers change after a manual edit, compare the two texts
and explicitly choose which to keep. Analysis uses the displayed description
and mode. The other draft and structured answers are excluded from the request. A project download includes both drafts and
the guided answers, even when omitted from the submitted description.
Keep sensitive details and credentials out of both drafts.

### Import a document

Choose **Import document** in Workspace. Drop one file on the outlined
area or use **Choose file**. PDF, DOCX and UTF-8 TXT are read in your browser.
The file stays local. Check the editable preview, especially reading order,
line breaks, table cells and names. Enter a project name and select the
analysis mode. **Analyze Requirements** asks for confirmation before sending
the preview text and mode. Only the submitted text becomes the analysis
description. Do not include credentials or confidential information.

- One file up to 3 MiB. Extraction stops at 20 seconds and rejects text over
  20,000 characters. Analysis accepts 10 to 12,000 characters. Shorten longer
  previews yourself or split the file. No automatic shortening is applied.
- PDFs may have up to 25 pages. Pages without selectable text are flagged.
  Image-only documents need a text-based copy. There is no OCR.
- Word imports use the main document body, including paragraphs and table
  text. Images, headers, footers, comments and separate notes are excluded.
  Formatting and layout are not preserved. Protected files and some complex
  or highly compressed archives require a simpler export.
- Choose **Cancel extraction** to stop reading. Replacing a file keeps the
  old preview until extraction succeeds. **Restore original** discards edits
  after confirmation. **Remove** clears the current preview. Direct input
  and guided discovery keep their own drafts.

**Project privacy** Project downloads contain the filename, size, original extracted
text, edits and PDF page information in plain text. Removing sensitive text
from the preview does not remove it from the original. Earlier analyses retain
their sources after removal or replacement. Redact the source document before
importing it if those details must stay out of the project. Use a final brief
export for sharing after checking its contents.

### Project files

Expand **Project files** in the sidebar (on narrow screens open navigation first).
Use **New project**, **Save project** and **Open project**. Save downloads a
version 9 UTF-8 `.briefready.json` file, up to 4 MiB. Verify the download
before closing. Files are plain text, so store them privately and keep secrets
out of all free-text fields. No autosave, browser storage or hosted database
is used. Imported decisions are user-supplied and do not authenticate an author.

Files preserve the initial brief, current analysis, source evidence, resolved
gaps, submitted answer history, review decisions and unfinished edits. A fresh
analysis replaces the brief and allocates new display numbers. Clarification
retains UUIDs and API IDs even when reordered. Open validates before replacing
your work and does not submit project text. Analysis and clarification still
require the API. A project saved in live mode requires local live access and
confirmation to submit further live changes.

### Traceability matrix

Search the matrix by ID, source excerpt, classification, question, answer or
linked design. Select a filter to narrow the table and **Export matrix CSV**
to download matching rows. Project counts use all active requirements.
A covered requirement has approved criteria with current approved tests for
each. A recorded execution result is separate. Select a requirement or link
to inspect it in its workspace. Scroll the table horizontally on small screens.

### Prepare a software requirements specification

In **Final brief**, set a title, author and version, choose at least one
section and review the preview. The cover shows the project revision, open
items and exclusions. Save the project to retain settings. Report edits do
not change requirement reviews or create a new requirement revision.

- **Draft** includes the active requirements and can include proposed designs.
  Stale and rejected designs stay out of reports. Guided intake supplies
  recorded users and constraints when available. Missing details are labelled.
- **Approved content** limits requirements to human approvals. Each included
  design or relationship needs its own approval and all its requirement
  links in scope. Tests also need included criteria. General narrative is
  withheld. Source excerpts and linked questions remain as context. Review
  these before sharing, since an excerpt can mention other requirements.
- **Print / PDF** opens the browser print dialog. Choose Save as PDF there.
  **DOCX** creates an editable Word document locally. Markdown uses literal
  blocks for project text. Report CSV uses one field per row. Matrix CSV
  uses one requirement per row. Both protect spreadsheet formula prefixes.
- Full draft JSON retains the original brief and compatibility records
  alongside the report. Approved or customized section selections produce
  report-only JSON. Report downloads cannot reopen the editable project.

### Test Case Studio

Open **Test Case Studio** from the sidebar or follow a requirement from the
Quality cockpit, map or Acceptance criteria. Select a criterion for a local
Given/When/Then suggestion, or choose **Custom test**. A test needs at least
one linked requirement and a current criterion for every selected requirement.
Draft criteria can inform pending tests. Approve every linked criterion before
approving the design. Suggestions reuse the recorded wording and targets.
Review every step, especially when a criterion describes an exception or limit.

Saving a revision resets its design review. Check the earlier evidence in the
details panel before updating a stale test. Coverage counts requirements with
approved criteria where every approved criterion has a current approved test.
Approval never runs a test. Results, if present, belong to a specific revision.
Project history retains previous revisions and recorded results.

Search by ID or step, then filter by requirement or status. CSV and Markdown
downloads include all matching tests, including pending, rejected and stale
records when visible. They contain project text and revision identifiers.
Use **Save project** for the editable project and its full history.

### What-if impact analyzer

Choose **Impact analyzer** or **Explore impact** on a map card. Compare the
current text with your proposed change. The preview uses recorded links, so
missing links can hide real consequences. **Show paths on map** highlights
one shortest confirmed path per affected requirement. Suggested links remain
visible for context. The analyzer also describes each route in text.

Enter a reason and choose **Save proposal** before saving the project file.
Edits in the preview alone stay in memory. Select a saved proposal to revise
or discard it. A stale proposal needs a fresh comparison and **Save revision**.
To apply replacement wording, review the listed consequences, acknowledge the
comparison and choose **Apply wording**. Only one requirement changes. Review
decisions on its confirmed paths reopen. Check stale links, criteria and tests
before relying on coverage again. Previous predictions and evidence remain
attached without running analysis. Project history retains the earlier wording.

Deletion and other structural scenarios are preview only. Their impact lists
show what is connected today. The tool does not simulate a new graph or infer
the meaning of your edits.

### Workspace readiness and Requirement map

With an active brief, Workspace shows counts for open questions, requirements
awaiting human review and requirements without approved test coverage. Select
a count to inspect those records. The counts describe the submitted brief
even while you edit the next description.

Open **Requirement map** and choose a card or switch to **List**. Both
views use the same records. Search by ID, wording or source. Filter by
category, review state or connection. Select **Inspect selection** to move
keyboard focus to the details, evidence and relationship controls.

Drag the background or swipe to pan. With keyboard focus on the canvas,
use arrow keys to pan, Tab to reach cards and Enter to select. Use the
zoom buttons, **Fit** to see the whole map and **Reset** for the original
scale and position. Colors accompany text labels and the list spells out
each direction. On dense maps with more than 150 visible links, the canvas
draws the selected requirement's links. List retains all matching links.

**Add relationship** saves a pending link between current revisions.
Dependencies and refinements point from the dependent or more specific
requirement to its target. Conflicts are symmetric. Dashed links await
confirmation. Solid links are confirmed. Only confirmed current links drive
dependency traversal. Check stale links against both current revisions,
save and confirm again. Save the project to retain decisions. See
[Stage 11 verification](reports/stage11.md) for limitations.

### Clarifications

Open **Clarifications** after analysis. Questions appear in priority order.
Select **How priority works** for the rules. Use the priority and status
filters to inspect open, answered, deferred or drafted questions. A shared
question counts once. Open a linked requirement or its quality findings
without submitting anything.

Write a custom answer or select **Use suggestion** to copy a local template
into an empty draft. Replace every marked part, including the brackets.
**Clear draft** removes the pending text. **Decide later** keeps a question
open. Use **Answer now** to resume. **Revise answer** keeps the saved answer
in effect until you explicitly submit the revision.

**Submit answers** sends all nonblank drafts through the existing clarification
workflow. Clear filters if they hide any drafts. Saving a project preserves
drafts and deferrals without confirming them. Guidance requires no extra
model calls. See the [priority rules and limitations](reports/stage10b.md).

### Acceptance criteria

Choose **Acceptance criteria** or open a requirement from **Quality cockpit**.
A criterion describes when to check something and what outcome to expect.
Select a requirement or a confirmed answer as the starting point, then
**Generate draft**. Check the wording and any extracted limit. Replace
marked gaps with agreed information or ask for clarification. **Custom
criterion** starts empty. Select multiple requirements to share a criterion.

**Save draft** adds a pending revision to the project. Use **Save project**
to download it. Approval, rejection and review are separate decisions.
Approving a criterion does not approve a requirement or record a test pass.
A stale version retains its original evidence. Check the current wording
and select applicable answers again before saving a fresh revision.

The numeric filter helps locate missing targets. Some outcomes can be
verified without numbers. Approved-content reports list current approved criteria for
in-scope requirements. Full draft JSON adds `approvedAcceptanceCriteria`. Confirmed
clarification answers are labelled separately. See [generation rules and
limitations](reports/stage10c.md).

### Quality cockpit

Choose **Quality cockpit** to inspect the current brief locally. Select a count
to see its definition and affected requirements. Filter by rule, suggestion
status, text or display ID. For coverage, reviews and source matches, use
**Show requirements outside this count** to find missing evidence.

Each suggestion gives the original requirement text, reason and a review
step. **Dismiss** applies to the current requirement revision and, for a
pair, its counterpart. Use **Dismissed** and **Restore** to undo it. Save
the project to keep dismissals. A later revision can trigger the same rule
again. Dismissing changes neither the requirement nor approval or coverage.

The English wording checks are approximate. The cockpit uses counts and
shows when a comparison is unavailable. See the [rules and counting
method](reports/stage10a.md) for limitations.

### Project history

Select **Project history** in the sidebar. The newest changes appear first.
Filter by requirement or change type, then select an entry to see its source,
time, reason, wording, category, answers and review decision. Strikethrough
shows removals and underline shows additions. **Compare versions** compares
an earlier version with the latest one for that requirement. Draft typing,
navigation and saving do not create history entries.

**Restore this version** previews the proposed changes, including requirements
affected by a shared answer. Confirm to append a new version with review
required. Existing approvals remain attached to the versions reviewed. A
restore runs locally, retains drafts and later questions, and uses the recorded
predictions without calling a model. Restoring an unanswered question reopens
it. Its superseded answers stay in project history outside the active API
answer list. After a fresh analysis, previous requirements are read-only.
Final brief exports describe the active brief. Save the project file to keep
the full timeline.

Version 1 files are validated and upgraded in memory. Their current requirements
and review decisions form a single imported snapshot with unknown event date.
Earlier wording and submitted answers already present in the file are preserved.
No prior timeline is inferred. Version 2 files keep their event IDs, revision
ancestry, decisions and timestamps. Version 3 files retain linked records
and their history. Version 4 adds discovery drafts and records the input
method and submitted description on new analysis events in Project history.
Version 5 adds the document draft and original extraction for document
analyses. Versions 1 through 4 open without a document draft. Earlier methods
remain unknown where unrecorded. Keep your original file when saving a new
version 9 copy. Versions 1 through 5 open with no dismissed quality suggestions.
Version 7 records criterion links to confirmed answers. Earlier projects
migrate without inferring these links. Version 8 records the type of change and links each
application to a specific proposal revision. Earlier proposals open as
preview-only scenarios. Version 9 adds report settings. Earlier projects
open in draft mode with every section enabled and blank author and version.
Earlier clients cannot open version 9 files.
Opening, migration and committing new history enforce the same 4 MiB
limit. If a migration or change would exceed it, BriefReady rejects the operation
without deleting older entries. Keep the original file and use a separate project
if necessary. History is a local record with no signature.

The [domain API](STAGE8_DESIGN.md#stages-8d-and-8e) preserves linked
acceptance criteria, test cases and results, relationships and proposals.
The criteria, relationship and proposal editors use these same operations. An approved criterion change or a change to an upstream
requirement can reopen human review. A restoration creates a fresh revision
and cannot reinstate an older approval. Clarification requests keep the existing
API contract. Use **Save project** to retain all records and review history.

The project schema and TypeScript types are generated from Pydantic. From
the repository root run `.\.venv\Scripts\python.exe -B scripts/project_schema.py --check`
to check for drift. Remove `--check` to regenerate after a reviewed schema
change. Update browser link and provenance validation and plan migrations
before changing the portable format.

### Frontend checks

Run inside `frontend` with ports 18752 and 18751 free. The Windows smoke test uses the existing Python environment and installed Chrome through playwright-core. It starts isolated loopback servers with keyless settings, uses the saved classifier, and shuts the servers down afterwards.

```powershell
node project.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd test -- --map
npm.cmd test -- --impact
npm.cmd test -- --cases
npm.cmd test -- --report
npm.cmd test -- --experience
npm.cmd test -- --criteria
npm.cmd test
npm.cmd test -- --mock-live
npm.cmd test -- --hosted
```

Use `node smoke.mjs --discovery --screenshots` for just the guided Chrome
workflow or `node smoke.mjs --documents --screenshots` for document intake.
Use `node smoke.mjs --criteria --screenshots` for the Studio and
`npm.cmd test -- --screenshots` for the main browser regression. These write local images to the ignored `frontend/screenshots/` directory.

Reviews include approvals. Pending means no human review on this version. Changes to a requirement or its linked questions clear that review. The match rate compares ML to the indicated source only where a suggestion exists.

Stage 4 passed ESLint, TypeScript, the Vite production build, the 70 backend tests and the Chrome smoke test. Browser checks include offline analysis, ML-only mode, correction, approval, filtering, answer revisions, unresolved exports, print rendering, errors, cancellation, keyboard navigation and mobile/tablet overflow checks.

## Stage 5E live analysis record

At `ab20b90`, one isolated backend analysis of “Students can reserve library books. Search should be fast.” returned HTTP 200 from `gemini-3.5-flash-lite` using the simplified JSON schema. The backend response passed validation. Both source excerpts matched verbatim, and rerunning the saved classifier locally reproduced both predictions.

| ID | Original evidence | Extracted requirement | LinearSVC | Gemini |
| --- | --- | --- | --- | --- |
| REQ-001 | Students can reserve library books. | Students must be able to reserve library books. | L · Legal | F · Functional |
| REQ-002 | Search should be fast. | The book search functionality must be fast. | F · Functional | PE · Performance |

Both disagreements were flagged for human review. Both gaps were medium severity and both questions remained open.

- Q-001 / GAP-001 / REQ-002 — What is the maximum acceptable response time for search queries to be considered 'fast'?
- Q-002 / GAP-002 / REQ-001 — How should students be authenticated or identified when reserving a library book?

Provider usage was 618 prompt tokens and 602 candidate tokens (1,220 total). The local run took 7.25 seconds including startup. There were no retries, redirects, fallbacks or clarification calls. Offline mode was restored. This single example does not measure accuracy, identify the earlier HTTP 400 cause, or verify real-provider browser interaction, clarification or deployment.

## Stage 5F offline integration verification

The `--mock-live` browser test enables the Live AI controls only in a temporary keyless server. It injects a local provider, blocks external connections and uses the saved ML pipeline. Chrome checks cancellation and confirmation, one analysis, a category correction and two answer rounds. The exported JSON retains both the three-second and revised two-second search targets, the original wording and the unanswered identification question.

The isolated clarification tests construct a prior brief without calling analysis. They intercept the SDK transport and check that reordered requirements retain source excerpts by ID and that an omitted gap linked to an open question survives refinement. All 88 offline backend cases passed. Real Gemini clarification remains unverified.

## API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Server, ML model, and Gemini configuration status (no secrets) |
| `GET` | `/api/model-info` | Metadata, 12 Promise+ categories, metrics, calibration disclaimer |
| `POST` | `/api/classify` | Predict categories in input order with the saved model |
| `POST` | `/api/analyze` | Extract atomic requirements, classify with ML, verify, identify gaps & questions (`mode`: `live`, `demo`, `ml_only`) |
| `POST` | `/api/clarify` | Apply user answers and category corrections, preserving IDs & unresolved questions |

## Standalone classification

Open **Classifier** without creating a project. Enter one requirement per line.
Classification sends the nonblank lines to the API only when requested. Project
files exclude the scratchpad. Opening another project, starting a new one or
reloading clears it. Copy and CSV use the filtered rows and prefix potential
spreadsheet formulas with an apostrophe.

Send JSON such as `{"statements":["Customers can track an order."]}` to
`POST /api/classify`. Supply 1 to 50 single-line strings, each up to 1,000
characters and up to 12,000 in total. A hosted batch uses one authenticated
request against the shared quota. The response is an ordered array of
predictions, including duplicates. No analysis mode or Gemini calls are involved.
Review rare categories and Legal manually. The model has no calibrated
confidence percentages. Model Lab explains the validation and test results.
Run `python scripts/lab_comparison.py --check` to verify the saved comparison.

## Modes and limits

- `LIVE_GEMINI_ENABLED=false` is the server default. Analysis and clarification reject explicit live requests with HTTP 403 even if a key is present. Omitted mode selects demo while live access is disabled. With live enabled, `DEMO_MODE=true` keeps demo as the default.
- `demo` uses local rules for simulated questions and suggestions. `ml_only` uses local segmentation and classification. Both run the saved TF-IDF + LinearSVC model. Only live responses can supply new Gemini predictions.
- Keep the server on loopback. **Do not enable public live access** until server-side authentication, authorization, rate limiting and quota controls are in place. CORS only controls browser access. Keep credentials server-side and out of Git. The separate Stage 3A verification script makes a real request and is outside the backend switch.
- Requests are limited to 512 KiB and descriptions to 12,000 characters. The API accepts up to 100 requirements, gaps, questions and historical answers each, 50 new answers by default and 100 corrections. Requirement text is limited to 1,000 characters. Local segmentation splits longer sentences into chunks.
- AI instructions plus prompt are capped at 64 KiB of UTF-8 text. This is a byte budget, not an exact input token count. The output budget defaults to 4,096 tokens with an 8,192 maximum. Large briefs may require smaller batches.
- The API is stateless. For clarification send back `brief_id`, `requirements`, `gaps` and `clarification_questions`. Map `original_description` to `project_description` and `confirmed_answers` to `confirmed_answers_history`. Specify the request mode and supply only new `answers` and `corrections`. Revisions remain in the answer history. The latest answer per question drives refinement. Clients must preserve the original state. The server cannot authenticate its provenance.

## Offline verification

```powershell
.\.venv\Scripts\python.exe -B scripts/test_offline.py
```

The runner removes inherited Google and Gemini settings, disables dotenv and third-party pytest plugin discovery, and blocks external Python socket connections. Windows asyncio needs local socket pairs. Tests use in-process HTTP clients, mocked provider responses and the saved model. No training or live API call is required.

Stage 6 adds four hosted security tests (92 total). The hosted Chrome check requires a current production build and uses an in-process quota stub.

Recovery baseline at `40c7098` passed 52 tests. The corrected suite passed **70 tests** on 64-bit Python 3.13.17, comprising 30 Stage 1, 7 Stage 2 and 33 backend cases. All four endpoints passed offline, including mocked analysis, disagreement review, answers, category corrections and refinement.

Held-out project-disjoint accuracy was 60.68% and macro F1 was 36.25%. Review classifications manually, especially for minority classes. LinearSVC margins are uncalibrated and are never reported as probabilities. Offline tests do not verify live provider availability, quotas or structured-output compatibility.

## Dataset License & Attribution

`data/raw/Promise+.arff` is sourced from [Zenodo record 12805484](https://zenodo.org/records/12805484) (`10.5281/zenodo.12805484`) under **CC BY 4.0**. See [`data/ATTRIBUTION.md`](data/ATTRIBUTION.md).
