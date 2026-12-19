# Stage 7B · Final conventional classifier investigation

**Retain production and close this cycle.** Neither challenger meets the
[policy recorded before fitting](POLICY.md). Prior validation informed the
comparison. The results are exploratory. The 702 reserved rows were excluded
from learning, vocabulary analysis, timing and scoring.

## Reproduction

Use the existing Python 3.13 environment at the repository root. The first
command repeats the bounded experiment and replaces only Stage 7B scores and
predictions. The second checks the saved evidence without fitting and rebuilds
the analysis. Both reuse the Stage 7A offline guard and hash-checked train IDs.

```powershell
.\.venv\Scripts\python.exe -B experiments/stage7b/weighting.py
.\.venv\Scripts\python.exe -B experiments/stage7b/analyze.py
```

The [Stage 7A](../stage7a/README.md) baseline and D use saved predictions.
The new model changes the original balanced LinearSVC to inverse square-root
frequency weights normalized to mean one per training fit. Word TF-IDF
(1–2 grams, sublinear TF, min_df 1), C grid, seed 42 and nested shuffled
StratifiedGroupKFold (5 outer, 3 inner) match baseline. All folds relearn IDF
and vocabulary. Inner macro F1 selects C. Selected C values differed from
baseline on folds 2 and 5, so this measures changing the weighting policy
with regularization reselected. D also changes word features, adds character
grams and uses a smaller C grid. Differences from D cannot isolate characters.

## Comparison

First three metrics are mean outer percentages. Minority F1 pools predictions
then averages six class scores. Size and single-item latency use a separate
unscored C=2 fit on 2,858 training rows with 103 timing samples. Local timings
are approximate across runs. No fitted weights were written.

| Variant | Macro F1 | Accuracy | Weighted F1 | Minority F1 | Wins vs baseline | Fit s | MB | Median / p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 33.04 | 62.14 | 60.21 | 23.17 | — | 0.526 | 4.146 | 0.55 / 1.24 |
| D, mixed sqrt | 33.66 | 64.05 | 60.58 | 23.84 | 4 | 3.172 | 4.086 | 2.55 / 4.90 |
| Original words, sqrt | 34.65 | 65.91 | 61.57 | 26.15 | 3 | 0.610 | 4.147 | 0.85 / 1.66 |

New macro F1 deltas in fold order were +1.49, +7.23, −1.31, +0.90 and
−0.25 points. Fold 2 accounts for most of the +1.61 mean gain. The new
model misses both the +2 point and four-win criteria. D misses the +2 point
criterion and loses 3.67 points on Look and Feel and 3.80 on Performance.
Both pass the resource screen using existing CPU dependencies.

## Pooled error analysis

Cells give F1 percent, then true positives / false positives. The last
column counts false negatives assigned Functional in the same model order.

| True label | Rows | Largest project (rows) | Baseline | D | Word sqrt | To Functional |
|---|---:|---|---|---|---|---|
| Legal | 197 | 82 (153) | 0.00 · 0/106 | 0.00 · 0/74 | 0.00 · 0/79 | 149 / 162 / 162 |
| Performance | 124 | 58 (12) | 44.75 · 49/46 | 40.95 · 43/43 | 43.56 · 44/34 | 44 / 60 / 56 |
| Scalability | 34 | 60 (12) | 20.45 · 9/45 | 21.95 · 9/39 | 26.67 · 8/18 | 12 / 12 / 17 |
| Fault Tolerance | 30 | 65 (10) | 10.26 · 2/7 | 15.79 · 3/5 | 17.14 · 3/2 | 11 / 12 / 17 |
| Portability | 41 | 52 (24) | 14.81 · 4/9 | 17.24 · 5/12 | 16.33 · 4/4 | 11 / 17 / 18 |

The new model shifts more of all five classes into Functional. Scalability
F1 rises despite losing one correct example because false alarms fall sharply.
Fault Tolerance gains only one correct example. Portability recall is unchanged.
Performance misses five additional cases. Keep human review visible for these
categories. Lower Legal false positives alone provide no useful Legal recall.

Projects 82 and 66 supply 188 of 197 Legal rows. Of 743 distinct lowercase
word tokens in project 82 Legal rows, 151 occur nowhere in the other training
projects and only 194 occur in other projects' Legal rows. Examples exclusive
to 82 include “vcd” in 55 Legal rows and “contracting” in 17. When 82 is
validated, these tokens have no training vocabulary entry. Portability also
clusters around project 52 with distinctive detector and telescope terms.
Performance is more dispersed. Concentration is a plausible explanation,
not a causal attribution. Document frequencies use the original tokenizer.

## Why D lost 3.21 macro points on fold 5

Both baseline and D chose C=2. Among 547 validation rows, D lost two of
three correct Maintainability predictions (projects 36 and 51, now Functional
and Legal) and both correct Look and Feel predictions (project 11, now
Functional). Their respective F1 drops from 35.29 to 14.29 and 9.09 to 0
account for 2.51 of 3.21 macro points. Performance lost one hit and added two
false positives. Functional gained four hits but added twelve false positives.
Security improved through five fewer false positives. Legal, Operational
and Scalability remained at zero in both models. Small denominators amplify
the effect of a few mistakes. The evidence identifies prediction changes,
without separating their individual feature and weighting causes.

[Analysis](analysis.json) contains all fold confusion counts, decision checks,
project vocabulary and changed fold 5 predictions grouped by project (true
label followed by old and new prediction). [Scores](results.json) and
[predictions](predictions.csv) cover only the new configuration. Source and
modifications are credited in [Promise+ attribution](../../data/ATTRIBUTION.md).
