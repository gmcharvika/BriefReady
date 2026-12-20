# Stage 9B local verification

20 December 2026 · Windows · Node v24.15.0 · installed headless Chrome

The clean upgrade branch started at `c290ca3`. Local main remained at
`921f6b7`. The schema, backend, adapter, lint, build and Chrome regression
sequence returned exit code 0. Test inputs were generated locally. No
production documents, external model requests or remote deployment were used.

## Extraction and recovery

| Case | Observed result |
| --- | --- |
| PDF | Chrome printed a two-page text fixture. The picker opened by keyboard and both page texts appeared in order. A mixed document flagged page 2 and saved its page number. A text-free PDF explained the scan limitation. A 26-page PDF, bad header/trailer, impossible cross-reference offset and invalid PDF structure failed. |
| DOCX | A generated ZIP with content types, relationships, Word text runs and table cells yielded two lines in order with the XML ampersand decoded. Tested encrypted entries, an Office compound-file header, high expansion ratio, DTD, malformed XML and truncated archive. All were refused. |
| TXT | A dropped uppercase extension opened. HTML-like characters stayed literal in the original preview and history. Invalid UTF-8, empty, whitespace-only, binary, mismatched PDF, unsupported extension and a synthetic credential pattern failed. |
| Limits | A file one byte over 3 MiB and 20,001 characters were rejected. A 12,001-character preview retained every character with analysis disabled. The isolated production test rejected two dropped files, waited for an actual 20-second stalled read to time out and accepted the next TXT file with zero POSTs. |
| Recovery | Cancelling a delayed read ignored its late completion. A failed replacement kept edited text. Restore original, removal, confirmation cancellation and switching to direct entry and back preserved the expected state. |
| Submission | No POST during import, review, save, reopen or cancelled confirmation. The one confirmed request contained exactly the edited text and demo mode. Project history preserved original content omitted from the request. |
| Compatibility | Verified v1 snapshots, v2 history, v3 trace records and a v4 guided draft. Tested v5 download, reopen, strict Python round trip, frozen source history, stale preview refusal, conflicting modes and bad source metadata. Hosted Chrome used the production PDF and ZIP workers and saved both sources under the existing demo access flow. |
| Presentation | Checked keyboard file selection and cancellation, labelled controls, status messages, and horizontal fit at 320, 390 and 768 pixels. Inspected desktop and narrow screenshots. Removed the duplicate native input exposed by shared CSS and asserted that it stays hidden. |

## Dependencies and boundaries

The installed frontend had no PDF or ZIP parser. After approval the two
direct dependencies were pinned with install scripts disabled. The npm
production audit reported zero known vulnerabilities at verification time.
The lockfile also records PDF.js's optional native canvas dependency and its
platform variants. The browser uses no native canvas package.

- [Mozilla PDF.js](https://github.com/mozilla/pdf.js) via `pdfjs-dist`
  6.5.438, Apache-2.0. Reads local bytes through a dedicated module worker
  with strict error handling. No document rendering, scripts, OCR or remote
  font assets are requested. Rejects password challenges and encrypted
  metadata. The encrypted fixture tested directly was DOCX. Encrypted PDF
  handling was inspected in code without a password-protected PDF fixture.
- [zip.js](https://github.com/gildas-lormeau/zip.js) via `@zip.js/zip.js`
  2.27.0, BSD-3-Clause. A dedicated worker uses the native stream build.
  Strict archive checks, CRC and overlap checking, duplicate and unsafe
  name rejection, 128 entries, 150-fold expansion per entry, 12 MiB aggregate
  declared and actual output, and 1 MiB per retained XML part. Only package
  metadata and the main Word part are retained. XML rejects DTDs and entity
  declarations. Word traversal is depth bounded. Links are never followed.
- License copies ship under `frontend/public/assets/`. The Vite development
  config pre-bundles the ZIP worker dependency to prevent a first-use reload.

Production bytes measured with Node file lengths and `gzipSync`. Columns
are asset name, raw bytes and gzip bytes. PDF and archive code load on demand.

```text
archive.worker-BryY5GcR.js 132766 61901
index-CbDMHuv5.js 316993 99860
index-DmagF9k-.css 24716 6590
pdf-DnloWjiT.js 451887 135882
pdf.worker.min-CIqJB0yW.mjs 1271915 380093
pdf.worker.min-CznDVcar.js 68 88
```

The guide and direct editor keep independent drafts. Project files still
have a 4 MiB cap. Original text remains in plain-text saves and history
after redaction of a preview. Text counts use browser UTF-16 units. PDF
reading order and spacing can differ from print. DOCX extracts body text
and tables without reconstructing layout. Some unusual but valid documents
may need re-export. Worker termination and text limits bound common failure
cases. They do not provide a hard browser heap limit or exhaustive validation
of every PDF object. Verification covered local Chrome, including a local
production server, without cross-browser or screen-reader certification.

## Reproduce

From the repository root with installed dependencies and free loopback
ports 18751 and 18752, run the following checks.

```powershell
.\.venv\Scripts\python.exe -B scripts/project_schema.py --check
.\.venv\Scripts\python.exe -B scripts/test_offline.py
Set-Location frontend
node project.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd test -- --screenshots
npm.cmd test -- --mock-live
npm.cmd test -- --hosted
node document-offline.mjs
```

For targeted intake checks run `node smoke.mjs --documents --screenshots`
inside `frontend`. The ignored `frontend/screenshots/` directory holds
`document-picker.png`, `document-preview.png` and `document-mobile.png`.

## Selected output

```text
PASS: schema and generated types match
platform win32 -- Python 3.13.17, pytest-9.2.0, pluggy-1.7.0
collected 92 items
tests\test_api_backend.py .............................................. [ 50%]
tests\test_arff_parser.py ..............................                 [ 85%]
tests\test_hosted.py ....                                                [ 90%]
tests\test_stage2_pipeline.py .......                                    [ 97%]
tests\test_stage5f.py ..                                                 [100%]
============================= 92 passed in 4.79s ==============================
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
✓ 1768 modules transformed.
✓ built in 3.19s
> test
> node smoke.mjs --screenshots
PASS: guided keyboard, contextual choices, skips, draft protection, mobile, review conflict, explicit analysis and provenance
PASS: local PDF, DOCX, UTF-8, scans, limits, encryption, XML safety, cancellation, drag/drop, recovery, mobile and confirmed preview-only request
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v5 project round trip
PASS: hosted guided draft preserves existing trace history
PASS: production PDF and DOCX extraction workers and project download
PASS: production same-origin access challenge, rejection, unlock and reload
PASS: production offline multi-file rejection, 20-second timeout, subsequent TXT retry, zero POST requests
```
