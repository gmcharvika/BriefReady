# Stage 7B decision policy

Recorded before fitting the one new configuration. Prior validation findings
informed this comparison. These engineering thresholds are exploratory and
cannot establish statistical significance.

Compare against Stage 7A baseline using unrounded scores. Recommend further
replacement review only if **all** conditions hold.

- Mean outer macro F1 rises by at least 2 percentage points and improves
  strictly in at least four of five paired project folds.
- Mean accuracy and weighted F1 each lose at most 1 point.
- Pooled minority macro F1 does not decrease (A, LF, MN, SC, FT, PO).
  No single pooled class F1 falls by more than 3 points.
- Uncompressed size stays within 1.5 times baseline, local median prediction
  within 5 ms and p95 within 15 ms. Timings are approximate screening measures.
- Saved assignments, hashes, fixed seeds, fold scores and out-of-fold predictions
  permit independent verification with existing pinned dependencies.

Reuse Stage 7A scores for baseline and D. Fit only original word features with
inverse square-root weights, using the baseline C grid (0.25, 0.5, 1, 2) and
the same nested 5 by 3 grouped split. This isolates the weighting rule with
regularization reselected inside each outer training fold. Budget 60 inner
fits, five outer refits and one unscored C=2 resource fit. No follow-up tuning.

If none qualify, retain production and close conventional ML this cycle.
Even a pass requires separate approval before held-out evaluation or adoption.
