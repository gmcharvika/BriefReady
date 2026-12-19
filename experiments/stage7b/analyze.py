"""Reconstruct errors, check scores and apply POLICY.md without model fitting."""
from collections import Counter, defaultdict
import csv
import json
from math import isclose
from statistics import mean

from weighting import HERE, PREVIOUS, a


def check(rows, result, expected):
    assert len(rows) == len(expected)
    assert {r["record_id"]: (r["fold"], r["project_id"], r["actual"]) for r in rows} == expected
    assert all(r["predicted"] in a.CLASS_LABELS for r in rows)
    matrices = {}
    for i in range(6):
        subset = [r for r in rows if not i or r["fold"] == str(i)]
        table = {k: Counter(r["predicted"] for r in subset if r["actual"] == k)
                 for k in a.CLASS_LABELS}
        detail = {}
        for k, counts in table.items():
            tp = counts[k]
            support = sum(counts.values())
            fp = sum(t[k] for t in table.values()) - tp
            f1 = 2 * tp / max(1, support + tp + fp)
            detail[k] = dict(support=support, tp=tp, fp=fp, fn=support-tp, f1=f1,
                             predicted=dict(counts.most_common()))
            if not i:
                assert isclose(f1, result["pooled"][k]["f1-score"])
        matrices[str(i) if i else "all"] = detail
        if i:
            fold = result["folds"][i-1]
            assert isclose(fold["macro_f1"], mean(d["f1"] for d in detail.values()))
            assert isclose(fold["weighted_f1"],
                           sum(d["support"]*d["f1"] for d in detail.values())/len(subset))
            assert isclose(fold["accuracy"], sum(d["tp"] for d in detail.values())/len(subset))
            assert fold["c"] == float(max(fold["inner"], key=lambda c: mean(fold["inner"][c])))
    for key, value in result["mean"].items():
        assert isclose(value, mean(f[key] for f in result["folds"]))
    return matrices


def decision(base, candidate):
    delta = {k: 100*(v-base["mean"][k]) for k, v in candidate["mean"].items()}
    paired = [100*(c["macro_f1"]-b["macro_f1"])
              for b, c in zip(base["folds"], candidate["folds"])]
    changes = {k: 100*(candidate["pooled"][k]["f1-score"]-base["pooled"][k]["f1-score"])
               for k in a.CLASS_LABELS}
    rare = 100*(candidate["minority_f1"]-base["minority_f1"])
    cost = candidate["resources"]
    gates = dict(macro=delta["macro_f1"] >= 2, folds=sum(x > 0 for x in paired) >= 4,
                 accuracy=delta["accuracy"] >= -1, weighted=delta["weighted_f1"] >= -1,
                 minority=rare >= 0, classes=min(changes.values()) >= -3,
                 size=cost["bytes"] <= 1.5*base["resources"]["bytes"],
                 latency=cost["median_ms"] <= 5 and cost["p95_ms"] <= 15)
    return dict(delta_pp=delta, fold_pp=paired, class_pp=changes, minority_pp=rare,
                gates=gates, eligible=all(gates.values()))


def main():
    texts, y, groups, ids = a.train_rows()
    expected = {ids[j]: (str(i), groups[j], y[j])
                for i, (_, val) in enumerate(a.folds(y, groups, 5), 1) for j in val}
    previous = json.loads((PREVIOUS / "results.json").read_text())
    results = {k: previous["results"][k] for k in ("baseline", "sqrt")}
    new = json.loads((HERE / "results.json").read_text())
    assert new["hashes"] == previous["hashes"] == a.HASHES
    assert new["minority"] == previous["minority"]
    assert new["grid"] == previous["plan"]["baseline"][2]
    results["word_sqrt"] = new
    rows = defaultdict(list)
    with (PREVIOUS / "predictions.csv").open(newline="") as f:
        for row in csv.DictReader(f):
            if row["experiment"] in results:
                rows[row["experiment"]].append(row)
    with (HERE / "predictions.csv").open(newline="") as f:
        rows["word_sqrt"] = list(csv.DictReader(f))
    confusion = {}
    for name, result in results.items():
        confusion[name] = check(rows[name], result, expected)
        assert isclose(result["minority_f1"],
                       mean(confusion[name]["all"][k]["f1"] for k in new["minority"]))
    decisions = {k: decision(results["baseline"], results[k]) for k in ("sqrt", "word_sqrt")}
    # Document frequencies, without fitting a vocabulary or scoring any test text.
    tokenize = a.features("original").build_tokenizer()
    docs = [set(tokenize(t.lower())) for t in texts]
    vocabulary = {}
    for k in a.CLASS_LABELS:
        counts = Counter(groups[y == k])
        project, n = counts.most_common(1)[0]
        local = Counter(w for j, d in enumerate(docs) if groups[j] == project and y[j] == k for w in d)
        outside = {w for j, d in enumerate(docs) if groups[j] != project for w in d}
        other_class_docs = {w for j, d in enumerate(docs) if groups[j] != project and y[j] == k for w in d}
        unique = sorted((w for w in local if w not in outside), key=lambda w: (-local[w], w))
        vocabulary[k] = dict(project_counts=dict(counts.most_common()), largest=project, share=n/sum(counts.values()),
                             distinct_words=len(local), exclusive_words=len(unique),
                             overlap_same_label=len(set(local) & other_class_docs),
                             top_exclusive_df={w: local[w] for w in unique[:8]})
    transitions = defaultdict(Counter)
    lookup = {r["record_id"]: r["predicted"] for r in rows["baseline"]}
    for r in rows["sqrt"]:
        if r["fold"] == "5":
            before, after = lookup[r["record_id"]], r["predicted"]
            if before != after:
                transitions[r["project_id"]][f'{r["actual"]} {before}->{after}'] += 1
    evidence = dict(decisions=decisions, vocabulary=vocabulary, fold5_transitions=transitions,
                    confusion=confusion)
    (HERE / "analysis.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf8")
    print("Verified 3 x 2,858 predictions and 15 outer folds")
    print(decisions, new["resources"], new["minority_f1"])
    for k in ("L", "PE", "SC", "FT", "PO"):
        v = vocabulary[k]
        print(k, v["largest"], v["share"], v["top_exclusive_df"],
              [m["all"][k]["predicted"] for m in confusion.values()])
    for k in a.CLASS_LABELS:
        print(k, [(d["tp"], d["fp"], d["fn"], round(100*d["f1"], 1))
                  for d in (m["5"][k] for m in confusion.values())])
    print(dict(transitions))


if __name__ == "__main__":
    main()
