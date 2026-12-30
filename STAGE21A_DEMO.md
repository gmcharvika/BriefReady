# BriefReady Stage 21A | Classroom rehearsal

**Opening line** — “A college wants a hackathon portal. How do we turn a vague request into something a developer can build and a tester can check?”

## Before class

Run these in two PowerShell terminals from the repository root. Use the local V2 branch. The public URL still serves the earlier version.

```powershell
$env:PYTHON_DOTENV_DISABLED = "1"
.\.venv\Scripts\python.exe -m uvicorn briefready.api.app:create_app --factory --app-dir src --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd --prefix frontend run dev
```

Open http://127.0.0.1:5173/ in Edge. Wait for **Backend connected**. Choose **Offline Demo**. This runs local Machine Learning (ML) with simulated extraction. No live Gemini call is needed. Use Project files → Save project before replacing work, refreshing or leaving. The browser keeps screen addresses. It does not persist project contents on refresh. Reopen your downloaded JSON to continue.

## The connected demonstration

1. **Workspace** → open the mode picker → **Guided**. Point out the plain-language help. Switch to **Professional** for the exact labels below. Both views use one project.
2. **Try Little Oven** → **Analyze Requirements**. Expect seven statements on this offline baseline. “This is a fresh analysis. The model assigns categories independently of the extractor.” Check a row against Source evidence. Skip any correction you cannot justify.
3. **Workspace** → **Browse Examples** → **HackHub — College Hackathon Management** → **Continue** if prompted. Save any work you need first. Repeat to reset. This opens a prepared file and does not rerun analysis.
4. **Requirements** → **REQ-006**. Read the original prediction, Legal, and the recorded correction, Performance. “Speed is a response-time constraint. A human can overrule the label and preserve the evidence.” The raw input yielded nine offline statements, including the college introduction. The worked example keeps that sentence as scope and uses actual predictions for the other eight. The four questions and review decisions are prepared examples.
5. **Clarifications** → **Q-001** → **View suggestion** → **Use suggestion**. Edit to “Within two seconds of upload.” Press Back twice and Forward twice to show the draft survives. Click **Submit answers (1)**. Only submission records a decision. Leave security and reminders open to illustrate missing information.
6. **Quality cockpit** → inspect open questions, wording, unreviewed items and missing coverage. “A draft does not close a gap. A revised requirement may need fresh review.” Inspect REQ-005 for timing and REQ-007 for permissions.
7. **Acceptance criteria** → Requirement → **REQ-002** → **View suggestion** → **Use suggestion**. Check condition and expected confirmation → **Save draft** → **Approve criterion**. “Approval defines what counts as success.” For a second example select REQ-005 to draft the reminder. If Q-003 was answered, its evidence is linked.
8. **Test Case Studio** → Scenario source → **REQ-001** with “five students” → **View suggestion** → **Use suggestion**. Show Given, When and Then. **Save test draft** → **Approve test**. Compare with the existing four-student positive case. “Approval means we accept the plan. No hackathon application has been tested.” Security and timing plans are also illustrative.
9. **Requirement map** → follow 002 → 001, 003 → 002, 004 → 003 and 006 → 003. Each arrow reads “depends on”. The list gives the same evidence. Optionally choose **Add relationship** → reveal and use the suggested security refinement. Cancel and discard to leave the graph unchanged.
10. **Impact analyzer** → select REQ-001 → expand the saved or earlier proposal → **Use suggestion**. The proposed maximum is six. “Confirmation relies directly on registration. Submission, judging and response time are downstream. The old five-member rejection test must change.” Read the current calculated paths and affected reviews. Earlier proposals can become stale after review edits. Choose **Reset edits**. Do not save or apply.
11. **Traceability matrix** → compare REQ-001 with incomplete REQ-005. Coverage requires at least one approved current criterion and an approved current test for each approved criterion. **Project history** → show the correction, deadline answer, approvals and proposed change.
12. **Final brief** → **Draft**. Show scope, stakeholders, constraints, open questions, evidence and revisions. **DOCX** downloads editable Word content. **Print / PDF** → Save as PDF. Switch Content to **Approved content** for the restricted view. Unapproved information and unreviewed context are withheld. Save project JSON separately for recovery.
13. **Classifier** → **Add examples** → classify the three lines. Show the model's Legal prediction for “Submission confirmation should be fast.” The worked correction has not retrained the classifier. **Model lab** → **How the classifier works** → held-out results → confusion matrix → Stage 7A and 7B.
14. Stop here. Live AI has no authorized verification in this rehearsal. Do not present offline output as Gemini output.

## Ready answers

| Question | Suggested response |
| --- | --- |
| Q-001 · Confirmation speed | Within two seconds. |
| Q-002 · Confidential access | Only assigned judges and authorized organizers. |
| Q-003 · Reminder time | 30 minutes before submissions close. |
| Q-004 · Closing time, already answered | At the end of the 24-hour hackathon. |

## Viva notes

- **What is the AIML contribution?** Artificial Intelligence and Machine Learning. Natural Language Processing (NLP) turns requirement text into features using Term Frequency–Inverse Document Frequency (TF-IDF). A linear Support Vector Machine (SVM) chooses one of 12 labels. Its decision margins are not calibrated probabilities.
- **How did you prevent leakage?** Grouped Cross-Validation (CV) separates projects. Of 3,560 cleaned PROMISE+ rows, 2,858 were for training and 702 for held-out testing. No project or normalized text overlaps the partitions.
- **Why show macro F1?** Accuracy was 60.68%. Macro precision was 45.15%, macro recall 37.20%, macro F1 36.25% and weighted F1 57.65%. Precision measures correctness among predictions, recall measures how many true examples were found. F1 combines them. Macro F1 gives each category equal weight, making weak minority performance visible.
- **Why retain the original?** Stage 7A compared six approaches. Stage 7B examined softer class weights. Softer word weights won only three of five rounds. The mixed alternative exceeded allowed regressions for Performance and Look and Feel. These are training validation comparisons, separate from the held-out test.
- **What is the SEAM contribution?** Software Engineering and Agile Methodologies. Clarification resolves ambiguity. Acceptance criteria turn stakeholder intent into observable outcomes. Boundary testing checks four versus five. Change impact identifies work to revisit before the next iteration. The Requirements Traceability Matrix (RTM) links evidence to verification plans. The Software Requirements Specification (SRS) describes the selected revision.
- **Did the model learn from the correction?** No. Review changes the effective category in this project and retains the original prediction. Model changes require independent evaluation.

## Emergency route and rollback

If the API is unavailable, open HackHub locally and show REQ-006, a suggestion draft, the map, impact and Draft SRS. Skip submission, fresh inference and Model Lab until the backend reconnects. If local V2 cannot start, use https://briefready-charv-preview.vercel.app/ for the earlier offline experience without HackHub.

The annotated local tag `briefready-v1-stable` points to `6f67ddb`. To inspect V1 without disturbing V2 or local evidence, run `git worktree add --detach ../BriefReady-v1 briefready-v1-stable`. Ignored environments, screenshots and secrets do not follow the worktree. Production remains on Vercel deployment `dpl_BHS7Es8HPdNmFU55oFptLbT32Bsz`. If a later deployment needs rollback, verify that ID in the personal briefready-charv-preview project, obtain approval and use Vercel's rollback action. Recheck /health and the public alias.

## Local verification record

Stage 21A on `upgrade/briefready-demo-v2` includes navigation 95bd756, the worked project a0c3c71, suggestions and rehearsal ddc3d17, and presentation improvements 25d6e65. No push or deployment was performed.

| Check | Observed result |
| --- | --- |
| Edge before fix | Back from Clarifications left the app for the previous blank page |
| `node smoke.mjs --navigation` | Passed in Edge. Back twice, Forward twice, duplicate sidebar selection, draft, secondary route, editor cancel and Model Lab reload |
| `node smoke.mjs --hackhub` | Passed in Chrome. Seven Little Oven results, manual category correction, both modes, Q-001 edit and submission, criterion and test approvals, map, impact, matrix, history, SRS, inference, reset and import |
| HackHub baseline | 37 history entries. Two covered requirements (006 and 007). Traversal from 001 reached 002 directly and 003, 004 and 006 indirectly. No test executions |
| Export checks | Draft and approved DOCX XML contained the expected report lines. Chromium generated both print PDFs. No desktop Word or physical printer verification |
| `node smoke.mjs --samples` | Passed standalone. Six sizes from 320 to 1440 pixels. Keyboard access to all six choices. Analyze visible on 1280 × 720 |
| `node smoke.mjs` | Passed after distinguishing Workspace from Previous · Workspace in the automated selector. Keyboard, mobile widths, all 13 screens at 820 and 390 pixels, error handling, classifier, project recovery and Model Lab |
| `node project.test.mjs` | Passed domain, migration, graph, impact, coverage, provenance and strict import checks |
| `scripts/test_offline.py` | 117 passed including offline hosted quota and failure simulations. No live Redis load test |
| Frontend lint and production build | Passed. Vite reported a 598 KB minified main chunk before compression |
| Preservation | No changes across 41 tracked files in data, models, experiments and reports. Model SHA-256 `3fc6990b96be880e972489683e49212ca19c70abcf54045d79fa1a840b76f4fc`. Processed CSV SHA-256 `66fb581646c2b81f10321e33c044ac6d4179bd15186e4a75c6706c1fc13a8e74` |
| Privacy | All 79 untracked academic files left out of commits. Pattern scan of changes and bundled JavaScript found no matching keys. This is a limited check |

Run Node commands from frontend. Browser tests use local loopback servers and installed browsers. Run the Python suite from the repository root with the project virtual environment.

### Pending Stage 21B checks

Google's [model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) lists structured output support. The existing backend uses google-genai 3.12.0, JSON schema, bounded responses, timeouts and server-side validation. No live request, credential test, quota entitlement or billing verification was attempted. Keep production offline. Verify protected access, separate AI quotas and failure behavior before any approved live demonstration. No protected preview has been published. Check real projector legibility, assistive technology and final print pagination on the target devices.
