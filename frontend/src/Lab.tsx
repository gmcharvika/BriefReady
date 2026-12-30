import { useWords } from "./language";
import comparison from "./labComparison.json";
import report from "../../reports/model_evaluation.json";
import type { Model } from "./api";
const pct = (v: number) => (100 * v).toFixed(2) + "%";
export function Lab({ model: m }: { model: Model }) {
  const w = useWords();
  const s = report.split_summary,
    e = report.held_out_test_evaluation,
    t = m.evaluation_results.held_out_test_metrics;
  if (
    comparison.checksum !== m.dataset.processed_csv_sha256 ||
    m.dataset.processed_csv_sha256 !==
      report.dataset_checksums.processed_csv_sha256 ||
    t.accuracy !== e.metrics.accuracy ||
    t.macro_f1 !== e.metrics.macro_f1
  )
    return (
      <p role="alert">
        {w("The bundled evaluation does not match the connected model.")}
      </p>
    );
  const bars = Object.values(report.cross_validation_results).sort(
    (a, b) =>
      b.outer_cv_summary.macro_f1.mean - a.outer_cv_summary.macro_f1.mean,
  );
  const counts = m.class_labels.map(
    (c) =>
      [
        w(m.class_names[c]),
        s.train_class_counts[c] + s.test_class_counts[c],
      ] as const,
  );
  const labels = e.confusion_matrix_labels as typeof m.class_labels;
  const describe = (i: number, j: number, n: number) =>
    "Actual " +
    w(m.class_names[labels[i]]) +
    ", predicted " +
    w(m.class_names[labels[j]]) +
    ", count " +
    n;

  return (
    <div className="lab">
      <h1>{w("Model lab")}</h1>
      <p>
        Promise+ · TF-IDF + {m.classifier_class} · {m.class_labels.length}{" "}
        requirement categories
      </p>
      <details>
        <summary>How the classifier works</summary>
        <p>
          Machine Learning (ML) is part of Artificial Intelligence (AI). This
          Natural Language Processing (NLP) pipeline uses Term Frequency–Inverse
          Document Frequency (TF-IDF) to weight words and phrases. A linear
          Support Vector Machine (SVM) assigns one category. Its margins are not
          probabilities.
        </p>
        <p>
          Cross-Validation (CV) keeps projects separate. The held-out test
          measures generalization to unseen projects.
        </p>
      </details>
      <h2>{w("Historical held-out test")}</h2>
      <p>
        Only the original saved model was tested on these reserved projects.
        Accuracy counts correct predictions. Macro F1 balances missed examples
        and false alarms, giving each category equal weight.
      </p>
      <div className="metrics">
        {[
          [pct(t.accuracy), "Held-out accuracy"],
          [pct(t.macro_f1), "Held-out macro F1"],
          [
            m.dataset.processed_record_count.toLocaleString("en-US"),
            "Cleaned records",
          ],
          [s.train_projects + s.test_projects, "Active projects"],
        ].map(([v, label]) => (
          <div key={String(label)}>
            <h2>{v}</h2>
            {w(String(label))}
          </div>
        ))}
      </div>
      <div className="dual">
        <section>
          <h2>{w("Project-disjoint split")}</h2>
          <p>
            From {m.dataset.raw_record_count.toLocaleString("en-US")} original
            records, duplicate and conflicting rows were removed. Training used{" "}
            {s.train_rows} records across {s.train_projects} projects. The
            held-out test used {s.test_rows} records from {s.test_projects}{" "}
            different projects.
          </p>
          <div className="split" aria-hidden="true">
            <span style={{ width: pct(s.train_ratio) }} />
          </div>
          <div className="actions">
            <b>Train · {pct(s.train_ratio)}</b>
            <b>Test · {pct(s.test_ratio)}</b>
          </div>
          <h2>{w("Original model selection")}</h2>
          <p>{w("Mean macro F1 · nested group-aware validation")}</p>
          {bars.map((x) => (
            <div key={x.display_name}>
              <div className="modelbar">
                <span>{x.display_name}</span>
                <b>{pct(x.outer_cv_summary.macro_f1.mean)}</b>
              </div>
              <meter
                aria-label={x.display_name}
                min="0"
                max="1"
                value={x.outer_cv_summary.macro_f1.mean}
              />
            </div>
          ))}
        </section>
        <section>
          <h2>{w("Class distribution")}</h2>
          {counts
            .sort((a, b) => b[1] - a[1])
            .map(([name, n]) => (
              <div className="bar" key={name}>
                {name}
                <meter
                  aria-label={name}
                  min="0"
                  max={Math.max(...counts.map((x) => x[1]))}
                  value={n}
                />
                {n}
              </div>
            ))}
        </section>
      </div>
      <ExperimentComparison />
      <h2>{w("Historical test confusion matrix")}</h2>
      <p>
        Held-out counts · actual categories down the left, predictions across
        the top. Darker cells represent a larger share of each row.
      </p>
      <div
        className="matrix"
        tabIndex={0}
        aria-label={w("Scrollable confusion matrix")}
      >
        <table>
          <thead>
            <tr>
              <th>{w("Actual")}</th>
              {labels.map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.confusion_matrix.map((row, i) => (
              <tr key={i}>
                <th>{labels[i]}</th>
                {row.map((n, j) => (
                  <td
                    key={j}
                    title={describe(i, j, n)}
                    aria-label={describe(i, j, n)}
                    style={{
                      backgroundColor:
                        "rgba(139,168,115," +
                        n /
                          Math.max(
                            1,
                            row.reduce((a, b) => a + b, 0),
                          ) +
                        ")",
                    }}
                  >
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {m.class_labels.map((c) => c + " · " + w(m.class_names[c])).join(" / ")}
      </p>
      <h2>{w("Per-class performance")}</h2>
      <p>
        Held-out test · Support is the number of actual examples in each class.
      </p>
      <div className="matrix" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>{w("Category")}</th>
              <th>{w("Precision")}</th>
              <th>{w("Recall")}</th>
              <th>F1</th>
              <th>{w("Support")}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((c) => {
              const v = e.per_class[c];
              return (
                <tr key={c}>
                  <th>{w(v.category_name)}</th>
                  <td>{pct(v.precision)}</td>
                  <td>{pct(v.recall)}</td>
                  <td>{pct(v["f1-score"])}</td>
                  <td>{v.support}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2>Reading the results</h2>
      <p>
        Functional requirements account for{" "}
        {pct(
          (s.train_class_counts.F + s.test_class_counts.F) /
            m.dataset.processed_record_count,
        )}{" "}
        of all cleaned records. Classes with few test examples can show large
        score changes from just one misclassification.
      </p>
      <p>
        Frequent classes have more influence on accuracy. Macro F1 gives each
        category equal weight. Inspect rare labels and source evidence even when
        models agree. {m.probability_disclaimer}
      </p>
      <a href="https://zenodo.org/records/12805484">
        Promise+ · Zenodo 12805484
      </a>{" "}
      · CC BY 4.0
    </div>
  );
}

const variants = {
  baseline: "Original word model",
  word: "Longer word phrases",
  mixed: "Words and character fragments",
  sqrt: "Mixed features, softer weights",
  logistic: "Logistic regression",
  hierarchy: "Two-step classifier",
  word_sqrt: "Original words, softer weights",
};
function ExperimentComparison() {
  const w = useWords();
  const { models, legalRows, legalTopTwo, baselineLegalRecall } = comparison;
  const gain = (key: "sqrt" | "word_sqrt") =>
    ((models[key].macro_f1 - models.baseline.macro_f1) * 100).toFixed(2);
  return (
    <section className="experiments" aria-label="Stage 7 comparisons">
      <h2>{w("Stages 7A and 7B · Training-only validation")}</h2>
      <p>
        Each of five rounds held back different projects from the training set
        of {report.split_summary.train_rows.toLocaleString("en-US")} statements.
        The {report.split_summary.test_rows} historical test statements were
        excluded. Compare rows within this table.
      </p>
      <div
        className="class-table"
        role="region"
        tabIndex={0}
        aria-label="Scrollable training validation results"
      >
        <table>
          <caption>
            Stage 7A compared six approaches. Stage 7B reused the original and
            mixed-weight results and tested softer weights on the original
            words.
          </caption>
          <thead>
            <tr>
              {[
                "Stage",
                "Approach",
                "Macro F1",
                "Accuracy",
                "Weighted F1",
                "Rare F1",
                "Rounds won",
              ].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(variants) as (keyof typeof variants)[]).map((key) => {
              const row = models[key];
              return (
                <tr key={key}>
                  <td>{key === "word_sqrt" ? "7B" : "7A"}</td>
                  <th scope="row">{variants[key]}</th>
                  <td>{pct(row.macro_f1)}</td>
                  <td>{pct(row.accuracy)}</td>
                  <td>{pct(row.weighted_f1)}</td>
                  <td>{pct(row.minority)}</td>
                  <td>
                    {key === "baseline" ? "Reference" : row.wins + " of 5"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        The first three scores average the five rounds. Weighted F1 gives
        frequent categories more influence. Rare F1 combines predictions across
        rounds and averages the six categories with fewer than 100 training
        examples each. A win means higher macro F1 than the original in that
        round.
      </p>
      <div className="decision">
        <h3>{w("Why the original model stayed")}</h3>
        <p>
          Further review required at least 2 percentage points of macro F1
          improvement and wins in at least four rounds. Softer weights on the
          original words gained {gain("word_sqrt")} points and won{" "}
          {models.word_sqrt.wins} of five. Mixed features with softer weights
          gained {gain("sqrt")} points and won {models.sqrt.wins} of five, but
          Performance fell{" "}
          {Math.abs(comparison.mixedPerformanceDelta).toFixed(2)} points and
          Look and Feel fell {Math.abs(comparison.mixedDesignDelta).toFixed(2)}.
          Both drops exceeded the 3-point limit per category.
        </p>
        <p>
          <b>Legal needs human review.</b> The baseline identified{" "}
          {Math.round(legalRows * baselineLegalRecall)} of {legalRows} actual
          Legal statements in validation. Two projects supplied {legalTopTwo} of
          them. Language from so few projects may transfer poorly to new
          projects.
        </p>
      </div>
    </section>
  );
}
