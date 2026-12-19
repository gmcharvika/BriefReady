"""One prespecified ablation using Stage 7A's offline guard and training helpers."""
import csv
import json
from pathlib import Path
import platform
import sys
import warnings

HERE = Path(__file__).resolve().parent
PREVIOUS = HERE.parent / "stage7a"
sys.path.insert(0, str(PREVIOUS))
import run as a


def experiment():
    warnings.simplefilter("error", a.ConvergenceWarning)
    texts, y, projects, ids = a.train_rows()
    grid = a.PLAN["baseline"][2]
    output = a.np.full(len(y), "", dtype=object)
    metrics, records = [], []
    for i, (tr, val) in enumerate(a.folds(y, projects, 5), 1):
        scores = {c: [] for c in grid}
        for left, right in a.folds(y[tr], projects[tr], 3):
            train, valid = tr[left], tr[right]
            vectorizer = a.features("original")
            x = vectorizer.fit_transform(texts[train])
            v = vectorizer.transform(texts[valid])
            for c in grid:
                pred = a.fit("sqrt", c, x, y[train]).predict(v)
                scores[c].append(float(a.f1_score(y[valid], pred, average="macro", zero_division=0)))
        best = max(grid, key=lambda c: a.np.mean(scores[c]))
        vectorizer = a.features("original")
        classifier = a.fit("sqrt", best, vectorizer.fit_transform(texts[tr]), y[tr])
        output[val] = classifier.predict(vectorizer.transform(texts[val]))
        metrics.append(dict(**a._compute_metrics(y[val], output[val]), c=best, inner=scores))
        records.extend((i, ids[j], projects[j], y[j], output[j]) for j in val)
    assert len(records) == len(y) and set(output) <= set(a.CLASS_LABELS)
    pooled = a.classification_report(y, output, labels=list(a.CLASS_LABELS),
                                     output_dict=True, zero_division=0)
    minority = [k for k in a.CLASS_LABELS if sum(y == k) < 100]
    result = dict(
        python=platform.python_version(), sklearn=a.sklearn.__version__, numpy=a.np.__version__,
        hashes=a.HASHES, features="original", weighting="sqrt", grid=grid, seed=42,
        mean={m: float(a.np.mean([f[m] for f in metrics]))
              for m in ("macro_f1", "accuracy", "weighted_f1")},
        folds=metrics, pooled=pooled, minority=minority,
        minority_f1=float(a.np.mean([pooled[k]["f1-score"] for k in minority])),
        resources=a.benchmark("original", "sqrt", texts, y),
    )
    (HERE / "results.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")
    with (HERE / "predictions.csv").open("w", newline="", encoding="utf8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["fold", "record_id", "project_id", "actual", "predicted"])
        writer.writerows(records)


if __name__ == "__main__":
    experiment()
