# BriefReady | Academic AIML mini-project report source

**Suggested title** — *BriefReady: Human Review of Software Requirements Using TF–IDF, Linear Support Vector Classification and Optional Generative AI*

**Evidence boundary** — Working tree on `upgrade/briefready-v2`, checkpoint `6a7ccca`, including the local Stage 19 and 19B changes recorded in [HOSTING.md](HOSTING.md). The deployment copy differs from the repository root configuration. The dated project records and saved measurements below are historical evidence. No model was fitted, no live AI request was sent and no new benchmark was run to prepare this document.

## 1. Overview, problem statement and objectives

### Abstract

BriefReady helps people turn a project idea into a reviewable Software Requirements Specification (SRS). A user supplies text, checks suggested requirement types, answers questions, defines success conditions and prepares test cases. A trained text classifier assigns each statement one of 12 Promise+ labels. The application can obtain candidate statements from local rules or, when separately enabled, Google Gemini. Human decisions, source passages and revisions remain distinguishable throughout the workflow.

The main AIML experiment evaluated whether a classifier trained on requirements from one set of projects could classify requirements from previously unseen projects. After cleaning 3,677 rows, 3,560 remained. A balanced linear support vector classifier achieved **426 correct predictions out of 702** on the reserved projects, giving **60.68% accuracy and 0.3625 macro F1**. It performed substantially better on Functional requirements than on several quality categories. The results support using predictions to assist review. They do not establish that the resulting specification is complete or correct.

### Problem statement

A request such as “Search should be fast” leaves a key decision open. The implementation team needs to know which search, how quickly it must respond and under what conditions. Identifying a possible Performance requirement helps route the discussion, but the category alone cannot supply an acceptable time limit. When wording changes, the reviewer also needs to know which earlier decisions and tests may no longer apply.

### Objectives and evaluation questions

1. Collect descriptions from non-specialists and retain the words behind each proposed requirement.
2. Compare conventional NLP classifiers using a project-separated evaluation protocol. Which model best balances performance across categories?
3. Identify ambiguous or missing information without silently choosing a stakeholder's answer.
4. Let reviewers compare predictions, correct categories, approve versions and inspect the consequences of changes.
5. Produce specifications and verification plans whose contents can be traced to project decisions.
6. Keep the core workflow usable without a generative provider. Evaluate application behavior separately from classifier performance.

The classification unit is one labeled requirement statement. Extraction, question quality, usability and final document quality are separate research problems. The saved classifier metrics measure none of these directly.

## 2. Implemented capabilities

Professional is the default experience. Guided uses the same project state, actions and screens, with alternative labels, short explanations, a five-step project journey and context-sensitive next actions. A mode change preserves project work. The experience selector is independent of analysis mode.

| Professional view | Guided label | Implemented operations |
|---|---|---|
| Workspace | Describe your idea | Name a project, edit the description, browse examples, answer guided discovery questions, import a document, choose analysis mode and start analysis explicitly. Inspect readiness or resume earlier work. |
| Requirements | What your product needs | Search and filter by type, agreement, open questions and review state. Compare original text, classifier output and secondary suggestion. Record corrections with reasons, discard drafts, review, approve or revoke approval. Answer a linked question. |
| Clarifications | Questions to answer | Inspect question priority, reasoning, related evidence, gaps and downstream links. Filter, defer, edit example text, submit drafts, revise answers and inspect history. Jump from a valid draft to submission. |
| Quality cockpit | Check your project | Inspect clarity, testability, source matching, unanswered questions, model differences, human review, approval and test design coverage. Filter findings and dismiss individual suggestions for a particular revision. |
| Acceptance criteria | How to know it works | Start from requirement wording or confirmed answers, generate an editable draft or write a custom check, specify conditions, observable outcomes, targets and units, share across requirements, review and repair stale checks. |
| Test Case Studio | Plan how to test it | Create suggested or custom Given/When/Then test designs, associate requirements and criteria, filter, revise, approve, reject, inspect recorded results and export test designs. |
| Requirement map | How everything connects | Explore a graphical or tabular view, search, filter, pan, zoom and inspect details. Add and confirm dependencies, refinements and conflicts. Revisit stale relationships. |
| Impact analyzer | What a change could affect | Preview wording changes, deletion and other scenarios, follow direct and indirect effects, inspect linked questions and tests, save or discard proposals and explicitly apply supported wording revisions. Deletion is preview-only. |
| Traceability matrix | Track what’s covered | Follow source, type, questions, criteria, tests and relationships per requirement. Filter coverage and missing evidence, navigate to records and export CSV. |
| Project history | Changes you’ve made | Inspect the timeline, compare wording, evidence and decisions, filter by requirement or change type and restore eligible earlier versions as new revisions. |
| Final brief | Your final project document | Configure document metadata, content scope and sections. Inspect readiness, preview the professional SRS and export it. |
| Classifier | Identify requirement types | Classify a standalone batch without changing the active project. Show category counts, filter, copy and download CSV. Preserve duplicate statements and input order. |
| Model lab | How our trained model performs | Inspect the dataset distribution, split, held-out results, confusion matrix, per-class statistics, later experiments and reasons for retaining the model. |

### Shared workflows and safeguards

- **Input assistance.** Seven discovery steps cover project idea, people, features, platforms, design, expectations and other details. Eleven topics combine local prompts, selections and custom text. Users review the assembled description and reconcile later answer changes with manual edits.
- **Examples.** Little Oven, Campus library, Clinic scheduler and Local marketplace are editable starting points. Northbridge Library is a worked project. The shared registry uses the normal loading and import paths. Little Oven defaults to Offline Demo. Loading does not start analysis.
- **Practice.** The optional six-phase Little Oven walkthrough uses real offline actions, highlights, contextual prompts, scrolling and navigation controls. Users can skip, exit or restart. Practice is temporary and the earlier workspace is restored on exit.
- **Documents.** Browser-side extraction accepts a single PDF, DOCX or UTF-8 TXT file up to 3 MiB. PDFs are limited to 25 pages. Text previews have a 20,000-character limit and analysis takes 10–12,000 characters. Users edit and confirm the text to send. The uploaded binary stays in the browser. Image-only PDFs need a text version. Word extraction covers main-body paragraphs and tables.
- **Project handling.** Create, save and reopen projects, retain unsent drafts and history in project files, validate imported content, warn before replacing unsaved work and recover incomplete imported answers. Report exports serve a different purpose from editable project files.
- **Navigation and accessibility.** Grouped sidebar, project search and commands (Ctrl/Cmd+K), glossary, keyboard focus management, responsive panels, expandable evidence and reduced-motion support. Recommendations use actual pending decisions, draft changes, questions and test prerequisites. Opening a page never marks work complete.
- **Quality rules.** The local checks cover subjective wording, missing targets, combined actions, unclear actors or actions, possible duplicates, conflicting constraints, unmatched sources and missing acceptance criteria. Question priority considers factors such as gap severity, shared decisions, conflicts and confirmed connections. These are review prompts with possible false positives.

Sources include [README](README.md), [application shell](frontend/src/main.tsx), [vocabulary](frontend/src/vocabulary.ts), [experience logic](frontend/src/experience.ts), [samples](frontend/src/samples.ts), [intake](frontend/src/intake.ts), [walkthrough](frontend/src/Walkthrough.tsx), [quality checks](frontend/src/quality.ts) and [clarification guidance](frontend/src/guidance.ts).

## 3. Technologies, frameworks and libraries

| Layer | Verified components | Purpose |
|---|---|---|
| Web client | React and React DOM 19.2.4, TypeScript 5.9.3, Vite 7.3.2, CSS | Components, typed project state and production build |
| Presentation | Lucide React, DM Sans and Newsreader variable fonts | Atelier icons and typography |
| Document handling | PDF.js (`pdfjs-dist` 6.5.438), zip.js 2.27.0, browser workers, XML and browser print facilities | Text extraction, archive handling, document downloads and print/PDF |
| API | Python 3.13, FastAPI 0.168.3, Pydantic 2.14.4, Starlette, Uvicorn | Typed requests, validation, ASGI service and local serving |
| Machine learning | scikit-learn 1.10.0, NumPy 2.5.5, SciPy 1.18.1, joblib 1.6.0 | Sparse features, training, inference, evaluation and persistence |
| Research tools | pandas 3.1.2, Matplotlib 3.11.2, notebook tooling | Data inspection, plots and reproducible analysis |
| Optional provider | google-genai 3.12.0, python-dotenv | Structured Gemini generation and local settings |
| Testing | pytest, FastAPI TestClient, Node assertions, Playwright Core 1.58.2 with Chrome, ESLint 9.39.2, TypeScript | Unit, integration, browser and build verification |
| Hosting | Vercel, Upstash Redis REST, Python Requests, Redis Lua | Static assets, Python function, shared atomic quotas |

Versions come from [frontend/package.json](frontend/package.json), [runtime pins](requirements-runtime.txt), [training pins](requirements-train.txt), [development pins](requirements-dev.txt) and [model metadata](models/model_metadata.json). Separate the training environment from the deployed runtime in the report.

## 4. Hardware and software requirements

| Use | Evidence-based requirements |
|---|---|
| Public reviewer | A device with a modern browser, JavaScript enabled, network access to the hosted service and local storage space for downloads. Chrome is the verified browser family. Mobile layouts were checked down to 320 CSS pixels. |
| Local inference | A 64-bit system running Python 3.13 with the pinned runtime dependencies, trusted pipeline and matching metadata. Python 3.13.17 is recorded in the model metadata. CPU-based execution is implemented. No GPU-specific runtime is required by this pipeline. |
| Frontend development | Node.js 24 and npm 11 per README, frontend dependencies from the lockfile and a browser. The local Vite client and FastAPI server use ports 5173 and 8000 by default. |
| Reproducing experiments | Raw ARFF, processing and training scripts, experiment dependencies and space for CSVs, model and figures. The raw file is 559,419 bytes and the model is 4,146,513 bytes. These are artifact sizes, not disk requirements for an installation. |
| Hosted operation | Vercel Python function with the model and metadata, static frontend, connectivity to a configured Upstash database and protected server-side configuration. |

The project does not establish minimum CPU speed, RAM, storage capacity, concurrent users or a guaranteed response time. Do not present invented minimum specifications. Offline Demo means no generative provider is needed. The browser still needs a reachable BriefReady API for inference. Running that API locally permits local inference without a cloud AI account.

## 5. System architecture and data flow

The React client owns the working project. A stateless Python service handles classification and analysis. The hosted entry point enforces offline settings. Redis coordinates API usage across function instances.

```mermaid
flowchart TD
  U[Reviewer] --> UI[React workspace]
  D[PDF / DOCX / TXT] --> E[Browser text extraction]
  E --> UI
  J[Editable project JSON] <--> UI
  UI -->|Hosted API| Q[Access and quota middleware]
  Q <-->|Counters only| R[(Upstash Redis)]
  Q --> API[FastAPI and Pydantic]
  UI -->|Local development| API
  API --> H[Hybrid requirements engine]
  H --> S[Local statement splitting and rules]
  H -. Optional enabled local mode .-> G[Gemini structured extraction]
  S --> M[Saved TF-IDF and LinearSVC]
  G --> M
  M --> V[Compare classifications and validate brief]
  V --> UI
  UI --> A[Human decisions, links and revisions]
  A --> O[SRS preview and exports]
```

### Request and response sequence

1. The client prepares a description, preserves unsent drafts and validates the requested action. Analysis requires user initiation.
2. For hosted API calls the middleware enforces request and quota policies. Pydantic checks fields, types and references. The API rejects invalid or oversized requests.
3. The engine resolves the selected mode. It extracts candidate statements, runs the saved classifier and assembles evidence, suggested labels, review flags, gaps and clarification questions as applicable.
4. The client checks the response against its submitted state. It associates stable local identities with API records and records revisions. A failed submission leaves the user able to correct or retry the draft.
5. Later updates send the relevant current brief and decision history. The server returns updated structured data. The client computes traceability, design coverage, change impact and document scope from the active project.

| HTTP operation | Purpose |
|---|---|
| `GET /health` | Service, model, demo and provider configuration status. Connectivity alone cannot prove Gemini availability. |
| `GET /api/model-info` | Algorithm, parameters, category names, dataset metadata and saved evaluation information |
| `POST /api/classify` | Ordered batch of 1–50 nonblank single-line statements, up to 1,000 characters each and 12,000 total |
| `POST /api/analyze` | Initial analysis of project text in an allowed mode |
| `POST /api/clarify` | Apply answers or corrections with mode-specific refinement |
| `POST /api/clarify/record` | Validate and record human decisions on a previously live-generated brief without provider generation |

Sources — [API factory](src/briefready/api/app.py), [schemas](src/briefready/schemas.py), [hybrid engine](src/briefready/services/hybrid_engine.py), [client API](frontend/src/api.ts) and [project adapter](frontend/src/project.ts).

## 6. Dataset source, audit and preprocessing

### Provenance

Promise+ is a labeled software-requirements dataset released on Zenodo on 24 July 2024 under CC BY 4.0 [1]. The source file is `data/raw/Promise+.arff`, relation `nfr`, encoded in UTF-8. The data section contains **3,677 statements from 88 active projects**. There are 90 declared project identifiers, of which 41 and 91 have no data rows. The cleaned source groups comprise 1,305 University, 1,176 Industry and 1,079 Unspecified records. Source group is provenance information.

The [dataset audit](reports/dataset_audit.md) reports that the paper's Table 2 gives a total of 3,677 but its category counts sum to 3,702. Look and Feel has 89 records in the ARFF versus 102 in the paper, and Usability has 212 versus 224. The difference totals 25. This study uses counts from the tracked file and preserves the discrepancy for reproducibility.

### Processing protocol

1. Check file size and hash. Strict parsing accepts 2,708 rows and flags 969 missing separators between quoted text and the category on lines 10–978. The specific recovery mode parses all 3,677 rows with 969 warnings. The raw file stays unchanged.
2. Preserve verbatim text and line numbers. For comparison only, collapse whitespace, trim and case-fold the text. This normalized string is used to detect duplicates and conflicting labels.
3. Exclude all eight rows from four groups whose identical normalized texts have different labels. This avoids choosing a label arbitrarily.
4. For 105 repeated same-label groups retain the earliest raw line and remove 109 subsequent rows. Of these groups, 85 span project boundaries.
5. Reconcile the counts. **3,677 − 8 − 109 = 3,560**. Save the clean rows, exclusion log, preprocessing summary and per-record split assignments. Each clean row retains its ID, line, project, source group, label, label name, text, comparison key and separator flag.

### Class distribution and data partition

| Code | Requirement type | Raw | Clean | Train | Test |
|---|---|---:|---:|---:|---:|
| F | Functional | 2258 | 2184 | 1773 | 411 |
| A | Availability | 71 | 67 | 56 | 11 |
| L | Legal | 209 | 209 | 197 | 12 |
| LF | Look and Feel | 89 | 88 | 74 | 14 |
| MN | Maintainability | 75 | 72 | 61 | 11 |
| O | Operational | 157 | 153 | 123 | 30 |
| PE | Performance | 163 | 159 | 124 | 35 |
| SC | Scalability | 95 | 93 | 34 | 59 |
| SE | Security | 237 | 219 | 168 | 51 |
| US | Usability | 212 | 206 | 177 | 29 |
| FT | Fault Tolerance | 35 | 35 | 30 | 5 |
| PO | Portability | 76 | 75 | 41 | 34 |
| **Total** | **12 classes** | **3,677** | **3,560** | **2,858** | **702** |

Functional represents 2,184 of 3,560 cleaned statements (61.35%). The other 1,376 examples are distributed across eleven non-functional types. The smallest, Fault Tolerance, has 35 examples. Consequently, a method can predict many records correctly while missing entire categories.

The test set contains 59 Scalability examples against 34 in training. This illustrates a consequence of keeping projects intact. The class mix can change substantially even when using a stratified grouping algorithm.

**Reproducibility files** — [Attribution](data/ATTRIBUTION.md), [parser](src/briefready/arff_parser.py), [preprocessing](src/briefready/preprocess.py), [audit JSON](reports/dataset_audit.json), [clean CSV](data/processed/promise_plus_clean.csv), [excluded rows](data/processed/excluded_rows.csv), [preprocessing report](data/processed/preprocessing_report.json), [split CSV](data/processed/split_assignments.csv) and [split summary](data/processed/split_summary.json).

## 7. Natural language processing and feature extraction

### Candidate statements and local rules

Offline Demo uses deterministic segmentation. It splits at newlines or whitespace following a period, question mark or exclamation point, trims surrounding separators and divides long spans into chunks of at most 1,000 characters. It rejects more than 100 statements. A single sentence can still contain several distinct needs.

An ordered keyword search produces a separate demo label. Security terms include “encrypt” and “password”, while “latency” and “response time” can suggest Performance. Functional is the fallback. A distinct vague-term list flags expressions such as “fast”, “secure”, “scalable” and “easy to use” and prompts clarification. The rules are inspectable heuristics. They do not learn from corrections.

### Learned text representation

The training pipeline passes only `requirement_text` into `TfidfVectorizer`. It lowercases text, retains word unigrams and bigrams, sets `min_df=1`, uses sublinear term frequency and disables accent stripping. It does not add a custom stemming, lemmatization or stop-word removal stage. Project IDs, category names, source groups, file line numbers and duplicate-detection keys are excluded from the predictive features.

For a term occurring $f_{t,d}>0$ times in statement $d$, the configured sublinear term frequency is $1+\ln f_{t,d}$. With the vectorizer's default smoothed inverse document frequency, the weight before row normalization is

$$
w_{t,d}=(1+\ln f_{t,d})\left[1+\ln\left(\frac{1+N}{1+df_t}\right)\right].
$$

Here $N$ counts training statements and $df_t$ counts those containing the term. Absent terms receive zero. The default L2 normalization scales each nonzero statement vector to unit length. A phrase such as “response time” can appear as two individual words and a two-word feature. Repetition increases the weight more slowly than raw counts would.

Vocabulary and IDF are learned inside the training fold. Validation and test text use the fitted transform. The saved pipeline combines the transform and classifier so prediction uses the same feature mapping. Word sequences encode some local context but do not by themselves establish a requirement's intended meaning.

## 8. Algorithms, training and validation methodology

### Experimental design

The learning task is supervised, single-label, 12-class text classification. The unit of partitioning is the project. This guards against estimating performance on one project's wording using other records from the same project.

- **Reserved test set.** Use `StratifiedGroupKFold` with five splits, shuffling and seed 42. Consider candidates that contain all classes on both sides. Select the fold closest to 20% test size, breaking ties by fold index. The recorded choice is fold 1.
- **Partition check.** Training has 2,858 records from 69 projects (80.28%). Test has 702 records from 19 projects (19.72%). The intersection contains zero project IDs and zero normalized texts. These checks were independently repeated from both CSVs during preparation of this document. They cannot rule out every semantic paraphrase.
- **Model comparison.** Apply nested grouped cross-validation to the training partition alone. Each of five outer folds estimates generalization to other projects. Three inner grouped folds select parameters using macro F1. All candidates share the outer folds. Each training fold fits its own feature extractor.
- **Refit and evaluation.** Select the model family with the highest mean outer macro F1. Repeat grouped tuning on the complete training partition, refit the selected pipeline with the chosen parameters, then score the reserved test set. The historical evaluation is for that fitted model.

| Candidate | Decision principle | Parameters investigated |
|---|---|---|
| DummyClassifier | Predict the most frequent training category, providing an imbalance baseline | `strategy=most_frequent` |
| Multinomial Naive Bayes | Combine class priors and conditional term evidence on nonnegative text features | Alpha 0.1, 0.25, 0.5 or 1.0, with and without fitting class priors |
| Balanced logistic regression | Fit linear class scores with logistic loss and class weighting | C 0.5, 1, 2, 5 or 10, maximum 2,000 iterations |
| Balanced LinearSVC | Learn linear separating margins for each class against the others | C 0.25, 0.5, 1 or 2, maximum 3,000 iterations |

Balanced weights increase the training penalty for errors in infrequent classes. For class $k$ with $n_k$ examples among $n$ training rows and $K$ classes, the balanced weight is $n/(K n_k)$. LinearSVC evaluates class scores of the form $w_k^T x+b_k$. The final choice was **LinearSVC with C = 2.0**. The model reports a predicted type. Its margins are uncalibrated and should never be presented as confidence percentages.

Implementation and evidence — [modeling.py](src/briefready/modeling.py), [training entry point](scripts/run_stage2.py), [classifier service](src/briefready/services/classifier.py) and [saved metadata](models/model_metadata.json).

## 9. Results and interpretation

### 9.1 Training-only nested validation

Scores are fractions. The accuracy and macro F1 columns show the mean and standard deviation of the outer folds. Dispersion across folds is not a confidence interval.

| Method | Accuracy | Macro precision | Macro recall | Macro F1 | Weighted F1 |
|---|---:|---:|---:|---:|---:|
| Majority | 0.6251 ± 0.0495 | 0.0521 | 0.0833 | 0.0640 ± 0.0032 | 0.4820 |
| Multinomial NB | 0.6316 ± 0.0333 | 0.3339 | 0.2463 | 0.2630 ± 0.0410 | 0.5829 |
| Balanced logistic regression | 0.6164 ± 0.0346 | 0.3676 | 0.3227 | 0.3074 ± 0.0554 | 0.5957 |
| **Balanced LinearSVC** | **0.6214 ± 0.0118** | **0.3743** | **0.3416** | **0.3304 ± 0.0594** | **0.6021** |

LinearSVC outer-fold macro F1 values were 0.4221, 0.2725, 0.3442, 0.2589, 0.3542. Naive Bayes had the highest mean accuracy in this comparison. LinearSVC led on the preselected class-balanced objective. The majority baseline's 0.6251 accuracy alongside 0.0640 macro F1 illustrates why accuracy alone would be misleading.

### 9.2 Reserved project results

For each class, precision equals $TP/(TP+FP)$ and recall equals $TP/(TP+FN)$. F1 is their harmonic mean. Macro F1 averages the individual class F1 scores equally. Weighted F1 weights those scores by actual class support. Accuracy divides correct predictions by the total number of statements.

| Statistic | Held-out value |
|---|---:|
| Accuracy | 0.6068 |
| Macro precision | 0.4515 |
| Macro recall | 0.3720 |
| Macro F1 | 0.3625 |
| Weighted F1 | 0.5765 |
| Correct / incorrect | 426 / 276 |

| Code | Precision | Recall | F1 | Correct / actual support |
|---|---:|---:|---:|---:|
| F | 0.7190 | 0.8029 | 0.7586 | 330 / 411 |
| A | 0.4375 | 0.6364 | 0.5185 | 7 / 11 |
| L | 0.1818 | 0.3333 | 0.2353 | 4 / 12 |
| LF | 0.7143 | 0.3571 | 0.4762 | 5 / 14 |
| MN | 0.0714 | 0.0909 | 0.0800 | 1 / 11 |
| O | 0.4583 | 0.3667 | 0.4074 | 11 / 30 |
| PE | 0.7857 | 0.3143 | 0.4490 | 11 / 35 |
| SC | 0.5000 | 0.0508 | 0.0923 | 3 / 59 |
| SE | 0.4096 | 0.6667 | 0.5075 | 34 / 51 |
| US | 0.3542 | 0.5862 | 0.4416 | 17 / 29 |
| FT | 0.5000 | 0.2000 | 0.2857 | 1 / 5 |
| PO | 0.2857 | 0.0588 | 0.0976 | 2 / 34 |

### 9.3 Error analysis

- **Class concentration.** Functional accounted for 330 of the 426 correct predictions. Among the remaining 291 actual non-functional statements, 96 received the exact subtype (32.99%). This is a calculation from the confusion matrix, not a separate binary-classification experiment.
- **Missed constraints.** The model identified only 3 of 59 Scalability and 2 of 34 Portability examples. It assigned Functional to 40 Scalability, 21 Portability and 18 Performance records. A reviewer should check platform, capacity and timing constraints even when Functional is suggested.
- **Confusion in the other direction.** Of the true Functional examples, 35 were assigned Security and 24 Usability. The errors go in both directions.
- **Precision versus recall.** Performance precision was 0.7857 but recall was only 0.3143. The classifier missed many genuine Performance requirements despite reasonable precision when selecting that label.
- **Sparse evidence.** Fault Tolerance had only five test records, so one additional correct prediction would change recall by 20 percentage points. The results do not justify confident generalizations about this class.

The following CSV is the saved test confusion matrix in the project's label order. Rows are actual labels and columns are predictions. The entries are counts, not percentages.

```csv
Actual,F,A,L,LF,MN,O,PE,SC,SE,US,FT,PO
F,330,6,4,1,6,1,2,1,35,24,0,1
A,3,7,0,0,0,0,0,0,1,0,0,0
L,6,0,4,1,0,1,0,0,0,0,0,0
LF,3,0,2,5,0,0,0,0,2,2,0,0
MN,9,0,0,0,1,0,0,1,0,0,0,0
O,7,1,3,0,2,11,0,0,1,3,0,2
PE,18,0,1,0,0,0,11,1,4,0,0,0
SC,40,0,4,0,0,6,0,3,3,2,0,1
SE,11,1,3,0,0,2,0,0,34,0,0,0
US,8,0,1,0,0,0,0,0,1,17,1,1
FT,3,0,0,0,0,0,0,0,1,0,1,0
PO,21,1,0,0,5,3,1,0,1,0,0,2
```

### 9.4 Later experiments and model retention

Stages 7A and 7B investigated alternatives using training projects alone. These are exploratory validation scores. None of these challengers received a new held-out score in the recorded comparison.

| Configuration | Mean accuracy | Mean macro F1 | Mean weighted F1 |
|---|---:|---:|---:|
| Original balanced linear SVM | 0.6214 | 0.3304 | 0.6021 |
| Word 1–3 grams, minimum two documents | 0.5803 | 0.3095 | 0.5758 |
| Mixed word and character features | 0.5889 | 0.3166 | 0.5822 |
| Mixed features, inverse square-root weights | 0.6405 | 0.3366 | 0.6058 |
| Mixed features, one-vs-rest logistic regression | 0.6201 | 0.3302 | 0.5986 |
| Hierarchical functional/subtype SVMs | 0.5008 | 0.2846 | 0.5213 |
| Original word features, inverse square-root weights | 0.6591 | 0.3465 | 0.6157 |

The final challenger gained about 1.61 percentage points of mean macro F1 and won three of five paired folds. The predefined Stage 7B policy required at least two points and four wins, along with other safeguards. The mixed, softer-weight candidate won four folds but lost more than three F1 points each on Performance and Look and Feel. **The original pipeline remained in use.** The policy was an engineering decision rule, not a significance test. The original training-partition comparison also found 188 of 197 Legal records concentrated in two projects and zero pooled baseline Legal recall. This differs from the held-out Legal recall of 0.3333 because the evaluated rows and fitted models differ.

Sources — [machine-readable evaluation](reports/model_evaluation.json), [evaluation report](reports/model_evaluation.md), [Stage 7A](experiments/stage7a/README.md), [decision policy](experiments/stage7b/POLICY.md), [Stage 7B](experiments/stage7b/README.md) and [Model Lab comparison data](frontend/src/labComparison.json).

## 10. Generative AI and Gemini integration

### Three analysis modes

| User choice | Request / result mode | Source of statements and secondary suggestions | Availability |
|---|---|---|---|
| Offline Demo | `demo` / `offline_demo` | Deterministic segmentation, keywords, vague-term checks and simulated questions. Local classifier runs on the statements. | Public default and local option |
| ML Only | `ml_only` / `ml_only` | Local segmentation followed by the saved classifier, without Gemini or simulated clarification generation | Local and hosted |
| Live AI | `live` / `live_gemini` | Gemini structured extraction, suggested categories, gaps and questions, followed by local classification of the extracted wording | Requires explicit local server configuration and user confirmation. Disabled on the public deployment. |

The configured model identifier is `gemini-3.5-flash-lite`. The application uses the Google Gen AI SDK with a system instruction, a separately delimited untrusted JSON input, JSON response MIME type and a provider-facing schema derived from the application's structured types. The backend validates the response and its references. A schema-valid answer can still misunderstand a stakeholder.

The configuration defaults to a 30-second provider timeout and 4,096 output tokens. The configured maximum is 8,192 output tokens. Instructions and input together are limited to 64 KiB of UTF-8 text, a byte budget rather than a token count. SDK retry attempts are set to one total attempt and automatic HTTP redirects are disabled. A failed live request does not silently switch model or substitute demo results. Quota exhaustion, provider unavailability and timeouts have distinct handling (HTTP 429, 503 and 504 respectively).

### Decisions and provenance

- The local model supplies the initial effective category in the absence of a human override. A distinct Gemini suggestion can agree or disagree. The UI compares demo labels separately. A disagreement calls for inspection. Agreement measures consistency between suggestions, not correctness against ground truth.
- A reviewer can apply an explicit correction and reason while retaining the original prediction, suggestion and evidence. An unapplied correction draft blocks approval of the unintended category. Changed versions can require renewed review.
- Recording answers for an imported live brief uses a dedicated validated route. It preserves the original wording and gaps and requires no Gemini credentials. Requesting an AI-generated revision is a separate action available only when enabled. Original answers remain in history, while the most recent answer per question drives refinement.
- Answer templates use marked placeholders. For example, a channel question can prompt a choice of notification method. Options such as SMS and email illustrate possibilities. They do not represent a stakeholder decision. Unresolved marked text cannot count as a complete submitted answer. Imported incomplete answers reopen for editing.

### Recorded examples

| Evidence | Recorded outcome | What it establishes |
|---|---|---|
| Stage 5E library example, README at checkpoint `ab20b90` | HTTP 200, two source excerpts matched, two disagreements, two questions. Usage was 618 input and 602 candidate tokens. | Structured extraction and local prediction replay worked for this request. |
| Preserved Little Oven Offline Demo baseline | Seven statements, seven Functional predictions, one question and zero demo disagreements | A deterministic regression reference for this input |
| Controlled final Stage 16B Little Oven provider run | One attempt, no redirects or live clarification requests, provider and backend HTTP 200, eight requirements, seven effective Functional and one Look and Feel, two disagreements, three gaps and two open questions | Eight verbatim source checks and eight local classifier replays succeeded. Schema validation passed. Usage was 717 prompt and 1,235 candidate tokens (1,952 total). |

The last two runs used the same description but produced different units of analysis. A raw count of disagreements cannot rank the methods. A valid comparison of extraction quality would require independently annotated statements, a matching protocol and multiple representative projects.

In the library example the classifier labeled a reservation statement Legal while Gemini suggested Functional. It labeled the search-speed statement Functional while Gemini suggested Performance. The system asked for a response-time target and an identification method. The value of this example is that it shows exactly where human judgment enters.

Sources — [provider service](src/briefready/services/gemini_service.py), [configuration](src/briefready/config.py), [Stage 5E and 5F records](README.md#stage-5e-live-analysis-record), [demo reference](frontend/screenshots/stage16b/baseline.json) and the local Stage 16B evidence `stage16b-final.local/result.json`. Cite only the summarized non-sensitive fields from local evidence. Do not attach raw provider logs, credentials or personal project downloads.

## 11. SRS generation and requirement traceability

### How evidence becomes a document

The Final brief view builds a snapshot of the current project with title, author, version, revision reference, inclusion policy and selected sections. Draft scope includes material awaiting review. Approved scope limits requirements to accepted versions. Linked criteria, tests and relationships must independently qualify, including their current requirement references. Tests must also reference included criteria. General narrative is withheld in approved scope. Linked questions and source quotations can still disclose surrounding context.

The generator offers eleven sections in this order.

1. Scope, stakeholders and constraints
2. Functional requirements
3. Non-functional requirements
4. Acceptance criteria
5. Test cases
6. Traceability matrix
7. Answer history
8. User corrections
9. Unresolved questions
10. Open gaps
11. Revision history

The preview keeps professional terminology across experiences. Export choices include browser printing or Save as PDF, editable DOCX, Markdown, JSON and CSV. Full draft JSON can include compatibility records and the original brief. Customized or approved-only JSON is report-scoped. Report CSV and matrix CSV have different row structures. The matrix uses one requirement per row. Spreadsheet-oriented exports guard against formula prefixes. An editable project must be saved separately.

### Traceability and change control

```mermaid
flowchart LR
  S[Source excerpt] --> R[Requirement version]
  R --> P[ML prediction and suggestion]
  P --> H[Human decision]
  R --> Q[Question or gap]
  Q --> A[Submitted answer history]
  R --> C[Acceptance criterion version]
  A --> C
  C --> T[Test design version]
  T --> X[Recorded result if present]
  R --> L[Confirmed relationship]
  L --> B[Other requirement version]
  R --> M[Traceability matrix]
  C --> M
  T --> M
  M --> D[SRS snapshot]
```

The diagram shows evidence links. A question may apply to several requirements, and a criterion or test may be shared. An edit can invalidate a dependent record even if its text was untouched. The system uses references to specific versions so affected work can be reviewed again.

- Dependencies and refinements are directed. Conflicts apply in both directions. Impact analysis follows current confirmed links and identifies affected records. Missing links can hide effects.
- A test design can start from a draft criterion. Approval requires approved supporting criteria. A requirement counts as covered only when it has at least one current approved criterion and **every** approved criterion has a current approved test.
- A covered requirement may never have been executed as a test. Test results belong to particular revisions. Approving a design cannot establish that the software passes.
- The history mechanism can bring back eligible previous content as a new revision. This preserves the earlier decisions rather than rewriting their historical record.

**Suggested worked example for the report.** Start with the saved library question about search speed. Show the original wording, predictions and unanswered question. Once a reviewer provides a real target, link the submitted answer to a criterion and a test. Show how revising that target affects earlier evidence. If using the three-second and two-second values from the Stage 5F fixture, explicitly label them synthetic test data.

Implementation — [SRS generator](frontend/src/report.ts), [download code](frontend/src/reportDownload.ts), [matrix](frontend/src/matrix.ts), [trace index](frontend/src/trace.ts), [criteria](frontend/src/criteria.ts), [test cases](frontend/src/cases.ts), [impact analysis](frontend/src/impact.ts) and [revisions](frontend/src/revisions.ts).

## 12. Storage, data structures and privacy

There is no hosted project database or automatic project synchronization. The application separates editable project data, persisted model artifacts and temporary quota counters.

| Data | Representation and lifetime |
|---|---|
| Active workspace | React state holding drafts, project details, initial and current briefs, identities, notes, corrections, history, links and report settings. A refresh can lose unsaved work. |
| Experience preference | A localStorage preference with an in-memory fallback. It does not persist the project. |
| Editable project | Version 9 UTF-8 `.briefready.json`, limited to 4 MiB. The import path handles supported earlier versions 1–8 through migration and validation. |
| API and schema | Pydantic models for requests, predictions, requirements, questions, gaps, answers and responses. The frontend uses generated TypeScript and JSON schema plus consistency checks. |
| Identity and revisions | Stable local UUIDs, display IDs such as REQ-001, API IDs, revision events, version references, review decisions and optional test results. Maps and sets support lookups, graph traversal and filtering. |
| Research artifacts | ARFF source, derived CSVs, JSON reports, PNG figures, model metadata and a serialized joblib pipeline. Inference loads the saved pipeline without training. |
| Upstash Redis | Atomic Lua reads, increments and expiration of short-lived usage counters. Private previews use access-code-derived identifiers. Public production uses a keyed identifier derived from the Vercel edge address. Redis is not a repository for requirements or answers. |

**Privacy implications.** The project download is plaintext and can include original extracted text, filename, edits, decisions and earlier sources. Redacting only the visible preview can leave original content in history. Redact documents before import and review exports before sharing. Stateless API validation checks consistency but cannot establish authorship of an imported decision. Only load trusted model binaries.

Sources — [project schema](frontend/src/project.schema.json), [TypeScript records](frontend/src/projectTypes.ts), [schema generator](scripts/project_schema.py), [project file handling](frontend/src/project.ts) and [quota implementation](src/briefready/api/access.py).

## 13. Testing, reproducibility and deployment

### Verification evidence by stage

| Scope | Evidence and observed result | Interpretation |
|---|---|---|
| Data integrity | Recounted the CSV partitions, checked disjoint project and normalized-text sets, matched artifact hashes and summed the test matrix during this review. | Saved records and reported totals agree. No retraining was needed. |
| Earlier release evidence | [Stage 16A audit](reports/stage16a.md) records 108 passing tests at that checkpoint and the browser, build and document-reader checks. | A historical count tied to that release. |
| Stage 18B verification | The recorded development session reported 116 backend tests and 15 browser suites passing, plus ESLint, TypeScript and Vite build checks. The saved live-project regression tested failed correction, blocked approval, successful correction, answer submission, history and reopening. | This session evidence predates the public-access changes. It is not a fresh full-suite count for Stage 19B. |
| Stage 19 private hosting | The hosted browser check verified same-origin cookie handling alongside the application access challenge. The protected preview accepted the correct code and rejected anonymous API calls. | A separate access policy from the public release. |
| Stage 19B public hosting | Six targeted hosted tests passed. A clean Chrome session received HTTP 200 for the production home page, health and model information. The service reported LinearSVC and 12 categories, Gemini disabled and the model loaded. Little Oven returned seven Functional predictions and one question. Model Lab rendered three tables. | Targeted production smoke test from the deployment session. No current uptime or throughput guarantee. |
| Shared quota | In the production session 20 API requests were accepted, the next returned HTTP 429 with `DEMO_LIMIT`, and a later health request returned HTTP 200 after expiry. | Direct evidence for the per-network window. The global caps below are verified from code, not a saturation test. |

Test coverage includes parser anomalies, duplicate and conflict handling, group isolation, invalid input, provider error mapping, mock transport, stale responses, project migration, placeholder validation, quality rules, approval gates, restoring versions, exports, keyboard navigation and responsive layouts. Automated coverage does not replace a controlled study with first-time users.

### Reproduction guide

Start at the repository root with the pinned environments already installed. These are reference commands for a separate verification session, not commands run to write this report. The build writes generated output. The saved-project browser regression requires its documented local fixture.

```powershell
.\.venv\Scripts\python.exe -B scripts/project_schema.py --check
.\.venv\Scripts\python.exe -B scripts/test_offline.py
Set-Location frontend
node project.test.mjs
npm.cmd run lint
npm.cmd run build
node smoke.mjs --hosted
```

The offline runner blocks external Python network access and dotenv loading. The hosted browser harness uses a local quota stub. Use the actual deployment evidence separately for Redis behavior. For a training replication, study [Stage 1 audit](scripts/run_stage1_audit.py) and [Stage 2 training](scripts/run_stage2.py) in a disposable research copy. Re-running them can replace saved outputs. Archive the original artifacts and record the software versions, random seed and split assignments.

### Production topology

The public release was verified at [briefready-charv-preview.vercel.app](https://briefready-charv-preview.vercel.app). The word “preview” is part of the project name. The stable production alias serves anonymous users. Private preview deployments retain their separate access challenge.

- The project uses Vercel Hobby and a Mumbai Upstash Free Redis database. Vercel serves the built React files and rewrites `/health` and `/api/*` to the Python entry point. The hosted entry point checks the model checksum, limits numerical-library threads, loads the classifier and forces offline settings.
- The tracked [vercel.json](vercel.json) specifies the frontend build, `frontend/dist`, source and model inclusion, a 60-second function duration and response security headers. The successful isolated release copy additionally flattened the runtime requirements include, disabled a redundant root installation, excluded development directories and selected Mumbai (`bom1`). Use the [deployment runbook](HOSTING.md) alongside the root file.
- Anonymous API access requires the explicit production flag and Vercel production environment. Redis receives a keyed identifier for an IPv4 address or IPv6 /64. The service rejects missing or malformed edge identity and fails closed when quota checks are unavailable. Production uses only the required Redis Secrets. The public workflow requires no Gemini key.
- The existing limits are 20 requests per network per minute, 60 globally per minute and 500 globally per 24-hour window. Windows start at first accepted use. The startup health and metadata reads count. Shared networks share the per-network allowance. The API rejects cross-site browser requests and enforces JSON and a declared request length limit of 512 KiB on POST.
- Do not describe the hosted service as permanently free, continuously available or capable of a specific number of concurrent users. The recorded deployment used free plans and is subject to their allowances.

### Artifact fingerprints

| Artifact | SHA-256 verified against local bytes |
|---|---|
| `data/raw/Promise+.arff` | `9772c11732b93a3b03d96f07bfacaaa552992ea492cb020c98284c930dbf510a` |
| `data/processed/promise_plus_clean.csv` | `66fb581646c2b81f10321e33c044ac6d4179bd15186e4a75c6706c1fc13a8e74` |
| `models/briefready_pipeline.joblib` | `3fc6990b96be880e972489683e49212ca19c70abcf54045d79fa1a840b76f4fc` |

The client checks the bundled evaluation against the connected model metadata and comparison checksum. This reduces the risk of displaying metrics for the wrong model. See [Model Lab](frontend/src/Lab.tsx), [hosted entry point](api/backend.py), [hosted tests](tests/test_hosted.py), [browser harness](frontend/smoke.mjs) and [Stage 18B regression](frontend/stage18.mjs).

## 14. Limitations and future enhancements

The right-hand column contains proposed research or engineering work. None is claimed as an implemented result.

| Observed limitation | Proposed follow-up and evaluation |
|---|---|
| Single-label classification cannot express several qualities in one statement. Local segmentation can preserve compound requests. | Annotate compound requirements, compare splitting strategies and investigate multi-label evaluation only after obtaining appropriate labels. |
| Minority categories have low support and some have weak recall. Legal examples are concentrated in very few projects. | Collect examples from additional independent projects. Establish an annotation guide and adjudicate disagreements. Report per-class support, macro F1 and errors by project. |
| Exact normalized duplicates were controlled, but equivalent paraphrases may remain. | Audit near-duplicates across project boundaries. Freeze a new external evaluation set before further model selection. |
| Margins are uncalibrated. Agreement does not guarantee correctness. | If probabilities are required, evaluate calibration using separate grouped validation data and reliability plots. Keep human review mandatory for consequential decisions. |
| A live demonstration does not establish extraction quality, factual correctness or consistent latency. | Create a reference set with expert-labeled requirement spans, gaps and useful questions. Measure matching precision and recall, source fidelity, reviewer acceptance and response-time distributions separately. |
| Document extraction can lose layout and reading order. Scans have no text layer. | Evaluate optional OCR and compare extracted passages against manually transcribed pages. Preserve a visible source review step. |
| Manual links can omit dependencies. A test plan does not demonstrate passing software. | Study link completeness with independent reviewers and consider importing independently verified test execution evidence. |
| Project files require explicit saving and contain sensitive plaintext. Shared networks can exhaust anonymous quotas. | Assess safer local storage and redaction workflows, monitor quota denials and evaluate access needs before adding any persistence or identity system. |
| Guided Mode and the walkthrough have functional checks but no reported controlled usability study. | Compare first-time task completion, time to first correct review, navigation mistakes and requests for assistance across the two experiences. Obtain consent and report the study design before drawing conclusions. |

### Suggested conclusion

The most defensible technical contribution is the combination of a reproducible, project-separated classification experiment with an inspectable requirements workflow. The model correctly classified 426 of 702 reserved statements, yet identified just three of 59 Scalability examples. A useful deployment therefore keeps the source text, competing suggestions and reviewer decisions visible. The application demonstrates how those decisions can be carried forward into criteria, tests and a specification while retaining unresolved questions. Further evidence is needed before claiming improved productivity, higher specification quality or safe autonomous classification.

## 15. Academic references and technical resources

### Primary academic sources

1. Carvalho da Silva, B., Nascimento, R., Braz Junior, G., Rivero, L., Galvão Martins, L. E., Pereira dos Santos, R., & Viana, D. (2024, July 24). *Promise+: A dataset of labeled software requirements* [Data set]. Zenodo. [DOI 10.5281/zenodo.12805484](https://doi.org/10.5281/zenodo.12805484). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The repository retains the original ARFF and separately records parsing warnings, removed duplicates, excluded label conflicts and derived splits.
2. *Promise+: expandindo a base de dados de requisitos de software Promise_exp*. (2024). Simpósio Brasileiro de Engenharia de Software (SBES 2024), pp. 291–301. Sociedade Brasileira de Computação. [DOI 10.5753/sbes.2024.3427](https://doi.org/10.5753/sbes.2024.3427). [Article record](https://sol.sbc.org.br/index.php/sbes/article/view/30370). Bibliographic details follow the repository's attribution file. Use the publisher's author ordering when formatting the final bibliography.

### Technical and reproducibility sources

3. BriefReady project. [Dataset audit](reports/dataset_audit.md), [preprocessing record](data/processed/preprocessing_report.json) and [split assignments](data/processed/split_assignments.csv). Primary evidence for counts and processing decisions.
4. BriefReady project. [Stage 2 model evaluation](reports/model_evaluation.md) and [full metrics JSON](reports/model_evaluation.json). Primary sources for the validation table, reserved scores and confusion matrix.
5. BriefReady project. [Stage 7A results](experiments/stage7a/results.json), [Stage 7B analysis](experiments/stage7b/analysis.json) and [replacement policy](experiments/stage7b/POLICY.md). Sources for the later comparison and retention decision.
6. BriefReady project. [Dependencies and runtime](pyproject.toml), [client manifest](frontend/package.json), [API contracts](src/briefready/schemas.py), [source of classifier settings](src/briefready/modeling.py) and [provider integration](src/briefready/services/gemini_service.py). Cite the version of each library actually used.
7. BriefReady project. [Stage 11 map verification](reports/stage11.md), [Stage 15 experience record](reports/stage15.md), [Stage 16A release audit](reports/stage16a.md), [README](README.md) and [hosting runbook](HOSTING.md). These describe different development stages. Use the current implementation for present-tense feature claims.

The external bibliographic links above are the ones recorded in the project. The supporting software reports are internal technical evidence, not additional peer-reviewed publications. Do not cite a software test as a user study or attribute BriefReady's classifier results to the Promise+ authors.

## 16. Recommended screenshots, graphs and diagrams

### Existing figures suitable for the results chapter

| Figure | File | Recommended caption and interpretation |
|---|---|---|
| 1 | [Class distribution](reports/figures/class_distribution.png) | Distribution of labeled requirements by category. Label the population shown and discuss the predominance of Functional requirements. |
| 2 | [Model comparison](reports/figures/model_comparison.png) | Model comparison on training projects using nested grouped validation. Explain why macro F1 determined selection. |
| 3 | [Confusion matrix](reports/figures/confusion_matrix.png) | Predicted versus actual categories for 702 held-out statements. Annotate the 40 Scalability examples predicted as Functional. |

### Suggested application plates

The following locally preserved Stage 18B captures illustrate the interface at that stage. They predate public release. A live-source label in a saved example describes provenance, not hosted Gemini availability. Check any screen for personal data before publication.

| Workflow | Professional | Guided | What the caption should show |
|---|---|---|---|
| Workspace | [Desktop](frontend/screenshots/stage18b/workspace-Professional.png) | [Desktop](frontend/screenshots/stage18b/workspace-Guided.png) | One project across two experiences, input choices and the next action |
| Requirements | [Laptop](frontend/screenshots/stage18b/review-Professional.png) | [Laptop](frontend/screenshots/stage18b/review-Guided.png) | Separate model suggestions, original evidence, pending work and human decisions |
| Clarifications | [Mobile](frontend/screenshots/stage18b/questions-Professional.png) | [Mobile](frontend/screenshots/stage18b/questions-Guided.png) | Question priority, drafts and unanswered counts on a narrow screen |
| Quality | [Narrow desktop](frontend/screenshots/stage18b/quality-Professional.png) | [Narrow desktop](frontend/screenshots/stage18b/quality-Guided.png) | Source matching and test design coverage as distinct indicators |
| Acceptance criteria | [Tablet](frontend/screenshots/stage18b/checks-Professional.png) | [Tablet](frontend/screenshots/stage18b/checks-Guided.png) | A need, its source passage and the choice to draft a check |
| Final brief | [Desktop](frontend/screenshots/stage18b/document-Professional.png) | [Desktop](frontend/screenshots/stage18b/document-Guided.png) | Scope controls, readiness checks, export choices and professional preview |

For a concise printed report, choose one comparison pair and one readable image for each subsequent step. Additional useful captures would show a confirmed map link, a traceability row with approved criteria and test status, the Model Lab results and a sample exported SRS page. Use the worked Northbridge project when showing completed links. Avoid presenting a proposed or unexecuted test as passed.

### Diagrams to include

- **Architecture** — Render the Mermaid diagram in Section 5. Keep the optional local Gemini path dashed and place Redis beside the hosted access checks.
- **Traceability** — Render Section 11's relationships. Distinguish approved designs from recorded executions and show how multiple questions can reference the same requirement.
- **Research pipeline** — Use the following diagram beside the methodology. The original reserved set has a single evaluation path.

```mermaid
flowchart TD
  A[3677 raw statements] --> B[Parse with 969 separator warnings]
  B --> C[Exclude 8 conflicting rows and 109 duplicates]
  C --> D[3560 statements from 88 projects]
  D --> E[2858 training rows, 69 projects]
  D --> F[702 reserved rows, 19 projects]
  E --> G[Five outer project folds]
  G --> H[Three inner folds with TF-IDF fitted inside each fold]
  H --> I[Compare four families by mean macro F1]
  I --> J[Retune on training data and fit LinearSVC with C = 2]
  J --> K[Evaluate saved model]
  F --> K
  K --> L[426 correct, macro F1 0.3625]
  E --> M[Later training-only experiments]
  M --> N[Original model retained]
```

**Final reporting check.** Keep the model version, evaluation population, analysis mode and source of each figure explicit. Never include authentication screens with populated credentials, provider payloads, private links or Redis settings. Do not merge measurements from different stages into a single claim of system accuracy.
