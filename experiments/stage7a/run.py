"""Offline Stage 7A comparison. Run from the repository root with Python 3.13."""
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import sys
from time import perf_counter
import warnings

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
for name in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[name] = "1"
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]
from test_offline import offline_guard
sys.addaudithook(offline_guard)

import joblib
import numpy as np
import sklearn
from sklearn.exceptions import ConvergenceWarning
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, f1_score
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import FeatureUnion
from sklearn.svm import LinearSVC
from briefready.modeling import CLASS_LABELS, TFIDF_PARAMS, _compute_metrics

HASHES = {
    "split_assignments.csv": "46efbe715a5d49163b3ea6a34e06f498c1fb6b32d3e13f19d2fc9dfa1835a71e",
    "promise_plus_clean.csv": "66fb581646c2b81f10321e33c044ac6d4179bd15186e4a75c6706c1fc13a8e74",
}
# Feature family, estimator, inner-CV regularization grid.
PLAN = {
    "baseline": ("original", "svc", [.25, .5, 1., 2.]),
    "word": ("word", "svc", [.5, 2.]),
    "mixed": ("mixed", "svc", [.5, 2.]),
    "sqrt": ("mixed", "sqrt", [.5, 2.]),
    "logistic": ("mixed", "logistic", [2., 5.]),
    "hierarchy": ("mixed", "hierarchy", [.5, 2.]),
}


def train_rows():
    data = ROOT / "data/processed"
    for name, expected in HASHES.items():
        if hashlib.sha256((data / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Unexpected Stage 2 input: {name}")
    with (data / "split_assignments.csv").open(encoding="utf-8", newline="") as f:
        splits = list(csv.DictReader(f))
    train = {r["record_id"]: r for r in splits if r["split"] == "train"}
    excluded = {r["project_id"] for r in splits if r["split"] == "test"}
    with (data / "promise_plus_clean.csv").open(encoding="utf-8", newline="") as f:
        rows = [r for r in csv.DictReader(f) if r["record_id"] in train]
    assert len(rows) == len(train) == len({r["normalized_text"] for r in rows}) == 2858
    assert len({r["project_id"] for r in rows}) == 69
    for r in rows:
        assert r["project_id"] not in excluded
        assert all(r[k] == train[r["record_id"]][k] for k in ("label", "project_id", "line_number"))
    return [np.array([r[k] for r in rows], dtype=object)
            for k in ("requirement_text", "label", "project_id", "record_id")]


def features(family):
    if family == "original":
        return TfidfVectorizer(**TFIDF_PARAMS)
    word = TfidfVectorizer(**{**TFIDF_PARAMS, "min_df": 2, "ngram_range": (1, 3)})
    if family == "word":
        return word
    char = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True,
                           min_df=3, max_features=16000)
    return FeatureUnion([("word", word), ("char", char)], transformer_weights={"char": .65})


def fit(kind, c, x, y):
    def svc(weights="balanced"):
        return LinearSVC(C=c, class_weight=weights, max_iter=3000, random_state=42)

    if kind == "hierarchy":
        nfr = y != "F"
        return svc().fit(x, nfr), svc().fit(x[nfr], y[nfr])
    if kind == "logistic":
        lr = LogisticRegression(C=c, class_weight="balanced", solver="liblinear",
                                max_iter=500, random_state=42)
        return OneVsRestClassifier(lr).fit(x, y)
    if kind == "sqrt":
        labels, counts = np.unique(y, return_counts=True)
        weights = 1 / np.sqrt(counts)
        return svc(dict(zip(labels, weights * len(y) / (weights @ counts)))).fit(x, y)
    return svc().fit(x, y)


def predict(model, x):
    if not isinstance(model, tuple):
        return model.predict(x)
    mask = model[0].predict(x)
    out = np.full(x.shape[0], "F", dtype=object)
    if mask.any():
        out[mask] = model[1].predict(x[mask])
    return out


def folds(y, groups, n):
    cv = StratifiedGroupKFold(n_splits=n, shuffle=True, random_state=42)
    for a, b in cv.split(y, y, groups):
        assert set(groups[a]).isdisjoint(groups[b])
        yield a, b


def benchmark(family, kind, texts, y):
    # Fixed C for resource measurements only. Never score a full-training fit.
    start = perf_counter()
    vectorizer = features(family)
    model = fit(kind, 2., vectorizer.fit_transform(texts), y)
    elapsed = perf_counter() - start
    buffer = io.BytesIO()
    joblib.dump((vectorizer, model), buffer)
    samples = []
    for text in texts[::28]:
        start = perf_counter()
        predict(model, vectorizer.transform([text]))
        samples.append(1000 * (perf_counter() - start))
    return dict(fit_seconds=elapsed, bytes=buffer.tell(), median_ms=float(np.median(samples)),
                p95_ms=float(np.percentile(samples, 95)))


def run():
    warnings.simplefilter("error", ConvergenceWarning)
    texts, y, groups, ids = train_rows()
    minority = [k for k in CLASS_LABELS if sum(y == k) < 100]
    outer = list(folds(y, groups, 5))
    results = {}
    records = []
    for family in ("original", "word", "mixed"):
        names = [k for k, spec in PLAN.items() if spec[0] == family]
        predictions = {k: np.full(len(y), "", dtype=object) for k in names}
        metrics = {k: [] for k in names}
        for i, (tr, val) in enumerate(outer):
            scores = {k: {c: [] for c in PLAN[k][2]} for k in names}
            for a, b in folds(y[tr], groups[tr], 3):
                left, right = tr[a], tr[b]
                vec = features(family)
                train_x = vec.fit_transform(texts[left])
                valid_x = vec.transform(texts[right])
                for k in names:
                    for c in scores[k]:
                        guess = predict(fit(PLAN[k][1], c, train_x, y[left]), valid_x)
                        scores[k][c].append(float(f1_score(y[right], guess, average="macro",
                                                          zero_division=0)))
            vec = features(family)
            train_x = vec.fit_transform(texts[tr])
            valid_x = vec.transform(texts[val])
            for k in names:
                c = max(scores[k], key=lambda value: np.mean(scores[k][value]))
                guess = predict(fit(PLAN[k][1], c, train_x, y[tr]), valid_x)
                predictions[k][val] = guess
                metrics[k].append(dict(**_compute_metrics(y[val], guess), c=c, inner=scores[k]))
            print(family, "outer fold", i + 1, flush=True)
        for k in names:
            pred = predictions[k]
            assert set(pred) <= set(CLASS_LABELS)
            per_class = classification_report(y, pred, labels=list(CLASS_LABELS),
                                              output_dict=True, zero_division=0)
            means = {m: float(np.mean([f[m] for f in metrics[k]]))
                     for m in ("macro_f1", "accuracy", "weighted_f1")}
            results[k] = dict(mean=means, folds=metrics[k], pooled=per_class,
                              minority_f1=float(np.mean([per_class[l]["f1-score"] for l in minority])),
                              resources=benchmark(family, PLAN[k][1], texts, y))
            for i, (_, val) in enumerate(outer):
                records.extend((k, i + 1, ids[j], groups[j], y[j], pred[j]) for j in val)
    report = dict(python=platform.python_version(), sklearn=sklearn.__version__, numpy=np.__version__,
                  hashes=HASHES, plan=PLAN, minority=minority, results=results)
    (HERE / "results.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    with (HERE / "predictions.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["experiment", "fold", "record_id", "project_id", "actual", "predicted"])
        writer.writerows(records)


if __name__ == "__main__":
    run()
