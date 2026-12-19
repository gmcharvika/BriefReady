# Stage 7A · Training-partition comparison

From the repository root with the existing Python 3.13 environment and
`requirements-full.txt` installed, run the following commands. The first
replaces only this directory's results and predictions. The second verifies
the saved run without retraining. Use the pinned scikit-learn 1.10.0.

```powershell
.\.venv\Scripts\python.exe -B experiments/stage7a/run.py
.\.venv\Scripts\python.exe -B experiments/stage7a/verify.py
```

The runner checks the Stage 2 CSV hashes, filters by the saved training IDs,
and uses 2,858 rows across 69 projects. No held-out fitting or scoring.
Shuffled StratifiedGroupKFold uses seed 42, five outer folds and three inner
folds. Each split fits its own vocabulary and IDF. Compatible estimators share
the identical sparse matrices. Inner selection uses sklearn macro F1 as in
Stage 2. Outer metrics include all 12 labels with undefined scores set to zero.
There are 14 regularization choices across six configurations, 210 inner
fits and 30 outer refits, counting each hierarchy or ensemble as one fit.

## Configurations

- Baseline replicates balanced LinearSVC with sublinear word TF-IDF (1–2,
  minimum document frequency 1). C ranges over 0.25, 0.5, 1 and 2.
- Word tests longer phrases (1–3) and discards single-document features to
  reduce project-specific vocabulary. Other SVMs use C of 0.5 or 2.
- Mixed adds within-word character grams (3–5, minimum frequency 3 documents,
  16,000 feature cap, weight 0.65) for morphological variation.
- Sqrt uses mixed features and inverse square-root class frequencies normalized
  to mean sample weight one in each fit. This softens rare-class weighting.
- Logistic uses mixed features and balanced one-vs-rest Logistic Regression
  with liblinear and C of 2 or 5. The pinned version warns that liblinear
  and LogisticRegression's C parameter are deprecated. Revisit before upgrades.
- Hierarchy uses mixed features and two balanced SVMs sharing C. Only predicted
  non-functional rows reach the subtype model trained on true NFR rows.

## Validation and local costs

First three percentages are unweighted outer-fold means. Rare F1 averages pooled
out-of-fold class F1 for the six classes with fewer than 100 training rows.

| Variant | Macro F1 | Accuracy | Weighted F1 | Rare F1 | Fit s | MB | Median / p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 33.04 | 62.14 | 60.21 | 23.17 | 0.526 | 4.146 | 0.55 / 1.24 |
| Word | 30.95 | 58.03 | 57.58 | 22.89 | 0.530 | 1.905 | 0.84 / 1.38 |
| Mixed | 31.66 | 58.89 | 58.22 | 22.87 | 1.986 | 4.085 | 8.02 / 11.57 |
| Sqrt | 33.66 | 64.05 | 60.58 | 23.84 | 3.172 | 4.086 | 2.55 / 4.90 |
| Logistic | 33.02 | 62.01 | 59.86 | 23.36 | 2.724 | 4.091 | 3.88 / 7.45 |
| Hierarchy | 28.46 | 50.08 | 52.13 | 22.01 | 1.470 | 4.086 | 3.43 / 5.62 |

Resource estimates use one separate full-training fit per variant at C=2,
in-memory uncompressed joblib serialization of the vectorizer and estimator,
and 103 individual training texts for timing only. Times vary with system load.
All use CPU and existing sparse sklearn dependencies. Character extraction
adds work, and the hierarchy may require a second prediction. No new hosting
service is needed. Linux memory, cold starts and concurrent throughput remain
unmeasured. Experimental weights were discarded.

## Pooled out-of-fold F1 by class (%)

| Label | Rows | Baseline | Word | Mixed | Sqrt | Logistic | Hierarchy |
|---|---:|---:|---:|---:|---:|---:|---:|
| F | 1773 | 78.9 | 75.7 | 76.2 | 79.5 | 78.4 | 68.7 |
| A | 56 | 52.9 | 49.3 | 48.2 | 50.8 | 55.2 | 51.5 |
| L | 197 | 0.0 | 0.0 | 0.7 | 0.0 | 0.7 | 0.6 |
| LF | 74 | 17.4 | 18.8 | 17.1 | 13.7 | 13.2 | 17.4 |
| MN | 61 | 23.2 | 25.4 | 23.0 | 23.5 | 24.5 | 24.6 |
| O | 123 | 23.0 | 20.0 | 22.2 | 22.0 | 23.4 | 20.5 |
| PE | 124 | 44.7 | 44.6 | 40.9 | 41.0 | 45.4 | 40.3 |
| SC | 34 | 20.5 | 16.5 | 18.4 | 22.0 | 19.5 | 13.8 |
| SE | 168 | 54.3 | 49.8 | 55.0 | 58.5 | 55.0 | 44.0 |
| US | 177 | 35.4 | 34.0 | 34.3 | 36.0 | 33.3 | 29.8 |
| FT | 30 | 10.3 | 13.6 | 14.0 | 15.8 | 10.5 | 12.2 |
| PO | 41 | 14.8 | 13.7 | 16.7 | 17.2 | 17.2 | 12.5 |

Sqrt improved four folds but lost 3.21 macro F1 points on fold five.
The mean gain of 0.62 points is exploratory. Keep the production baseline.
Investigate training-only errors and isolate the effect of weighting on the
original word features before proposing any replacement. Project 82 accounts
for 153 of 197 Legal examples. This concentration limits generalization evidence.

See [results.json](results.json) for scores, precision, recall, support,
inner searches and versions. [predictions.csv](predictions.csv) contains one
prediction per training ID and configuration. The source is [Promise+ under
CC BY 4.0](../../data/ATTRIBUTION.md). No requirement text is copied here.
