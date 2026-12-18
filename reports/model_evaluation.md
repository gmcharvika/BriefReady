# Stage 2 Model Evaluation Report

All metrics below come directly from deterministic, project-disjoint, leakage-free execution on the processed Promise+ dataset (`n = 3,560`).

## 1. Data Split & Leakage Verification

- **Strategy:** `StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)` grouped by `project_id`
- **Selected Test Fold:** Fold `1`
- **Train Partition:** 2,858 rows (80.28%), 69 distinct projects, all 12 classes present
- **Held-Out Test Partition:** 702 rows (19.72%), 19 distinct projects, all 12 classes present
- **Shared `ProjectID`s between train and test:** **0**
- **Shared normalized texts between train and test:** **0**
- **Predictive features:** `requirement_text` ONLY via `TfidfVectorizer` fitted strictly inside each training fold. `ProjectID`, `source_group`, and `line_number` are never passed as features.

## 2. Training-Set Nested Group-Aware Cross-Validation

Outer CV: `StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)` inside the training partition ONLY (identical folds for every model). Inner CV for hyperparameter selection: `StratifiedGroupKFold(n_splits=3)` optimizing Macro F1. The held-out test set was **not** touched during model comparison or hyperparameter tuning.

| Model | Accuracy (mean ± std) | Macro Precision | Macro Recall | Macro F1 (mean ± std) | Weighted F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Majority Baseline (DummyClassifier) | 0.6251 ± 0.0495 | 0.0521 ± 0.0041 | 0.0833 ± 0.0000 | **0.0640 ± 0.0032** | 0.4820 ± 0.0610 |
| Multinomial Naive Bayes | 0.6316 ± 0.0333 | 0.3339 ± 0.0577 | 0.2463 ± 0.0419 | **0.2630 ± 0.0410** | 0.5829 ± 0.0524 |
| Logistic Regression (balanced) | 0.6164 ± 0.0346 | 0.3676 ± 0.0777 | 0.3227 ± 0.0579 | **0.3074 ± 0.0554** | 0.5957 ± 0.0464 |
| Linear SVM (LinearSVC, balanced) ⭐ | 0.6214 ± 0.0118 | 0.3743 ± 0.0845 | 0.3416 ± 0.0519 | **0.3304 ± 0.0594** | 0.6021 ± 0.0438 |

**Selected model (highest outer-CV Macro F1):** **Linear SVM (LinearSVC, balanced)** (`linear_svc`)  
**Refit hyperparameters (chosen on full training set via inner `StratifiedGroupKFold`):** `{'C': 2.0}`

### Per-Model Fold Macro F1 Scores & Chosen Inner-CV Params

- **Majority Baseline (DummyClassifier):** fold Macro F1 = `[0.0587, 0.0681, 0.0641, 0.0661, 0.0631]`; per-fold selected params = `[{'strategy': 'most_frequent'}, {'strategy': 'most_frequent'}, {'strategy': 'most_frequent'}, {'strategy': 'most_frequent'}, {'strategy': 'most_frequent'}]`
- **Multinomial Naive Bayes:** fold Macro F1 = `[0.3141, 0.2739, 0.2828, 0.1911, 0.2532]`; per-fold selected params = `[{'alpha': 0.1, 'fit_prior': False}, {'alpha': 0.1, 'fit_prior': False}, {'alpha': 0.1, 'fit_prior': False}, {'alpha': 0.1, 'fit_prior': False}, {'alpha': 0.1, 'fit_prior': False}]`
- **Logistic Regression (balanced):** fold Macro F1 = `[0.3962, 0.2406, 0.3353, 0.2605, 0.3043]`; per-fold selected params = `[{'C': 2.0}, {'C': 2.0}, {'C': 10.0}, {'C': 10.0}, {'C': 10.0}]`
- **Linear SVM (LinearSVC, balanced):** fold Macro F1 = `[0.4221, 0.2725, 0.3442, 0.2589, 0.3542]`; per-fold selected params = `[{'C': 2.0}, {'C': 0.25}, {'C': 2.0}, {'C': 1.0}, {'C': 2.0}]`

## 3. Held-Out Test Set Evaluation (Untouched Until Selection)

| Metric | Score |
| --- | ---: |
| Accuracy | 0.6068 |
| Macro Precision | 0.4515 |
| Macro Recall | 0.3720 |
| **Macro F1-score** | **0.3625** |
| Weighted F1-score | 0.5765 |

### Per-Class Performance on Held-Out Test Set

| Label | Category | Precision | Recall | F1-score | Support |
| --- | --- | ---: | ---: | ---: | ---: |
| `F` | Functional | 0.7190 | 0.8029 | 0.7586 | 411 |
| `A` | Availability | 0.4375 | 0.6364 | 0.5185 | 11 |
| `L` | Legal | 0.1818 | 0.3333 | 0.2353 | 12 |
| `LF` | Look and Feel | 0.7143 | 0.3571 | 0.4762 | 14 |
| `MN` | Maintainability | 0.0714 | 0.0909 | 0.0800 | 11 |
| `O` | Operational | 0.4583 | 0.3667 | 0.4074 | 30 |
| `PE` | Performance | 0.7857 | 0.3143 | 0.4490 | 35 |
| `SC` | Scalability | 0.5000 | 0.0508 | 0.0923 | 59 |
| `SE` | Security | 0.4096 | 0.6667 | 0.5075 | 51 |
| `US` | Usability | 0.3542 | 0.5862 | 0.4416 | 29 |
| `FT` | Fault Tolerance | 0.5000 | 0.2000 | 0.2857 | 5 |
| `PO` | Portability | 0.2857 | 0.0588 | 0.0976 | 34 |

## 4. Figures & Artifacts

- Class distribution chart: [`reports/figures/class_distribution.png`](figures/class_distribution.png)
- Model CV comparison chart: [`reports/figures/model_comparison.png`](figures/model_comparison.png)
- Held-out test confusion matrix: [`reports/figures/confusion_matrix.png`](figures/confusion_matrix.png)
- Saved joblib pipeline: `models/briefready_pipeline.joblib`
- Model metadata: `models/model_metadata.json`

## 5. Interpretation & Score Calibration Note

- `LinearSVC` outputs uncalibrated signed decision margins (`decision_function`), **not** probabilities or confidence percentages. Downstream code must not present raw SVM scores as probability percentages.
- Class imbalance is severe (`F` is >61% of processed rows, while `FT` has only 35 rows across 12 projects). Minority classes evaluated across unseen projects exhibit lower recall/F1 than `F`.
