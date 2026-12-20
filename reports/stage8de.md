# Stage 8D and 8E local verification

20 December 2026 · Windows · Node v24.15.0 · installed Chrome headless

Branch `upgrade/briefready-v2` started clean at `2bd46d6`. Local `main`
remained at `921f6b7`. The final regression sequence exited 0 with a stop
on each failure. The Python runner used its offline guard. Browser runs
used loopback servers, a local provider fixture and a synthetic access code.
No production service, external model or deployment was involved.

## Checks and observations

| Area | Evidence |
| --- | --- |
| Schema | Regeneration check passed. A populated v3 browser file with all four kinds, approvals and execution evidence survived strict Pydantic validation and JSON comparison. |
| Compatibility | The v1 snapshot retained the imported state and unknown review date. Two reads of the same v2 data produced equal v3 histories. Hosted Chrome reopened a v2 sample and compared the migrated download with the original v3 project. |
| Identity | Reordering preserved identity. A replacement analysis retired old links even with reused API IDs. Past coverage remained queryable by head. Missing targets, duplicate edges, self-links, unknown heads, invalid pins and forged review transitions failed validation. |
| Approval | A suggestion supplied no coverage before approval. Test approval required approved criteria. An approved design with a failed execution retained its distinct result. Editing a criterion reopened review. A stale test needed new links and approval. |
| Traversal | A three-node cycle terminated and returned predecessor and edge versions. Conflicts traversed in both directions. An isolated revision staled a test via a shared criterion and preserved an unrelated test and approvals. Preview left serialized bytes unchanged. |
| Restore | Mock-provider Chrome loaded a populated file while disconnected, cancelled a preview, then restored at mobile width. The download retained all prior events, cleared affected approval and excluded stale coverage. JSON and Markdown contained the restored wording and omitted a project-only marker. |
| Safeguards | Tested size limits, malformed imports, draft preservation, synthetic credential exclusion, stale responses, hosted rejection, unlock and reload. The mock workflow made one analysis and three clarification requests. History operations added none. |

During development a coverage assertion used a cycle in which the second
criterion approval already invalidated a downstream test. The fixture now
establishes the criterion first. A separate no-edge case isolates the shared
criterion rule and checks the predicted records against the committed result.

## Reproduction

Run from the repository root with the existing virtual environment and
frontend dependencies. Free ports 18751 and 18752 are required.

```powershell
.\.venv\Scripts\python.exe -B scripts/project_schema.py --check
.\.venv\Scripts\python.exe -B scripts/test_offline.py
Set-Location frontend
node project.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd test
npm.cmd test -- --mock-live
npm.cmd test -- --hosted
```

## Selected final output

```text
PASS: schema and generated types match
platform win32 -- Python 3.13.17, pytest-9.2.0, pluggy-1.7.0
collected 92 items
tests\test_api_backend.py .............................................. [ 50%]
tests\test_arff_parser.py ..............................                 [ 85%]
tests\test_hosted.py ....                                                [ 90%]
tests\test_stage2_pipeline.py .......                                    [ 97%]
tests\test_stage5f.py ..                                                 [100%]
============================= 92 passed in 4.71s ==============================
PASS: v2 migration, typed cycles, proposal baselines, review invalidation, execution, coverage and corrupt links
PASS: preview parity, shared criterion, isolated approvals, stale repair and source coverage
PASS: pinned history after reorder, clarification, restore and replacement analysis
PASS: populated browser project round trips through strict Python schema
PASS: project identity, adapters, round trips, drafts, history, stale responses, strict imports and credential exclusion
> lint
> eslint src
> build
> tsc --noEmit && vite build
vite v7.3.2 building client environment for production...
✓ 1758 modules transformed.
dist/assets/index-0WjZWAyo.css                                 20.23 kB │ gzip:  5.59 kB
dist/assets/index-DQHTjOq8.js                                 287.63 kB │ gzip: 89.80 kB
✓ built in 2.38s
> test
> node smoke.mjs
PASS: keyboard project controls, unsaved protection, invalid import, new, save and lossless reopen
PASS: offline Chrome workflow, keyboard, responsive screens, errors, revisions, exports and model lab
> test
> node smoke.mjs --mock-live
PASS: history filters, approval, wording diff, restore preview, cancel, restore, export view, reopening and v1 migration
PASS: Live AI controls with injected local provider, 1 analysis and 3 clarification submissions
> test
> node smoke.mjs --hosted
PASS: production hosted v2 migration and populated v3 project round trip
PASS: production same-origin access challenge, rejection, unlock and reload
```

## Boundaries

The hosted run used the production bundle locally. Linux packaging, remote
hosting, live providers, maximum-size performance and future authoring
interfaces were outside this verification. See the
[design notes](../STAGE8_DESIGN.md#stages-8d-and-8e) for domain limits.
