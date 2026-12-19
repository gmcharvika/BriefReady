"""Check saved validation predictions independently, without fitting estimators."""
import csv
import json
from math import isclose
from statistics import mean

from run import HERE, ROOT, PLAN, CLASS_LABELS, folds, train_rows


def verify():
    _, y, groups, ids = train_rows()
    expected = {ids[j]: (str(i), groups[j], y[j])
                for i, (_, val) in enumerate(folds(y, groups, 5), 1) for j in val}
    report = json.loads((HERE / "results.json").read_text())
    original = json.loads((ROOT / "reports/model_evaluation.json").read_text(encoding="utf8"))
    baseline = original["cross_validation_results"]["linear_svc"]["fold_macro_f1"]
    with (HERE / "predictions.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(PLAN) * len(expected)
    assert set(PLAN) == set(report["results"])
    for name, result in report["results"].items():
        subset = [r for r in rows if r["experiment"] == name]
        assert len(subset) == len(expected)
        assert {r["record_id"]: (r["fold"], r["project_id"], r["actual"])
                for r in subset} == expected
        assert all(r["predicted"] in CLASS_LABELS for r in subset)
        for i in range(6):
            part = [r for r in subset if not i or r["fold"] == str(i)]
            scores, weights = [], []
            for k in CLASS_LABELS:
                count = sum(r["actual"] == k for r in part)
                found = sum(r["predicted"] == k for r in part)
                hits = sum(r["actual"] == r["predicted"] == k for r in part)
                score = 2 * hits / max(count + found, 1)
                scores.append(score)
                weights.append(count * score)
                if not i:
                    assert isclose(score, result["pooled"][k]["f1-score"])
                    assert count == result["pooled"][k]["support"]
            if not i:
                assert isclose(result["minority_f1"], mean(s for k, s in zip(CLASS_LABELS, scores)
                                                          if k in report["minority"]))
                continue
            fold = result["folds"][i - 1]
            assert isclose(fold["macro_f1"], mean(scores))
            assert isclose(fold["weighted_f1"], sum(weights) / len(part))
            assert isclose(fold["accuracy"], mean(r["actual"] == r["predicted"] for r in part))
            if name == "baseline":
                assert isclose(mean(scores), baseline[i - 1], abs_tol=1e-6)
        for key, value in result["mean"].items():
            assert isclose(value, mean(f[key] for f in result["folds"]))
        print(name, "verified")


if __name__ == "__main__":
    verify()
