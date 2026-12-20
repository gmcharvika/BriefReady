"""Project saved Stage 7 metrics into a small browser fixture without loading model weights."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]


def read(filename):
    return json.loads((ROOT / filename).read_text(encoding="utf8"))


def comparison():
    a = read("experiments/stage7a/results.json")
    b = read("experiments/stage7b/results.json")
    analysis = read("experiments/stage7b/analysis.json")
    historical = read("reports/model_evaluation.json")
    checksum = historical["dataset_checksums"]["processed_csv_sha256"]
    if a["hashes"] != b["hashes"] or checksum != a["hashes"]["promise_plus_clean.csv"]:
        raise ValueError("Stage 7 split or dataset mismatch")
    if a["minority"] != b["minority"]:
        raise ValueError("Inconsistent minority groups")
    models = {**a["results"], "word_sqrt": b}
    baseline = models["baseline"]
    summary = {}
    for key, result in models.items():
        if len(result["folds"]) != 5:
            raise ValueError("Expected five outer folds")
        summary[key] = {
            **result["mean"],
            "minority": result["minority_f1"],
            "wins": sum(f["macro_f1"] > ref["macro_f1"] for f, ref in
                        zip(result["folds"], baseline["folds"], strict=True)),
        }
    for key, decision in analysis["decisions"].items():
        delta = 100 * (summary[key]["macro_f1"] - summary["baseline"]["macro_f1"])
        if decision["eligible"] or abs(delta - decision["delta_pp"]["macro_f1"]) > 1e-8:
            raise ValueError("Revisit the production decision before changing the comparison")
    counts = analysis["vocabulary"]["L"]["project_counts"]
    return {
        "checksum": checksum,
        "models": summary,
        "legalTopTwo": sum(sorted(counts.values(), reverse=True)[:2]),
        "legalRows": sum(counts.values()),
        "baselineLegalRecall": baseline["pooled"]["L"]["recall"],
        "mixedPerformanceDelta": analysis["decisions"]["sqrt"]["class_pp"]["PE"],
        "mixedDesignDelta": analysis["decisions"]["sqrt"]["class_pp"]["LF"],
    }


if __name__ == "__main__":
    path = ROOT / "frontend/src/labComparison.json"
    content = json.dumps(comparison(), indent=2) + "\n"
    if "--check" in sys.argv:
        if path.read_text(encoding="utf8") != content:
            raise SystemExit("Regenerate the Model Lab comparison")
    else:
        path.write_text(content, encoding="utf8", newline="\n")
