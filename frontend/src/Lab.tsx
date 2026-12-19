import report from "../../reports/model_evaluation.json";
import type { Model } from "./api";
const pct = (v: number) => (100 * v).toFixed(2) + "%";
export function Lab({ model: m }: { model: Model }) {
  const s = report.split_summary,
    e = report.held_out_test_evaluation,
    t = m.evaluation_results.held_out_test_metrics;
  if (
    m.dataset.processed_csv_sha256 !==
      report.dataset_checksums.processed_csv_sha256 ||
    t.accuracy !== e.metrics.accuracy ||
    t.macro_f1 !== e.metrics.macro_f1
  )
    return (
      <p role="alert">
        The bundled evaluation does not match the connected model.
      </p>
    );
  const bars = Object.values(report.cross_validation_results).sort(
    (a, b) =>
      b.outer_cv_summary.macro_f1.mean - a.outer_cv_summary.macro_f1.mean,
  );
  const counts = m.class_labels.map(
    (c) =>
      [
        m.class_names[c],
        s.train_class_counts[c] + s.test_class_counts[c],
      ] as const,
  );
  const labels = e.confusion_matrix_labels as typeof m.class_labels;
  const describe = (i: number, j: number, n: number) =>
    "Actual " +
    m.class_names[labels[i]] +
    ", predicted " +
    m.class_names[labels[j]] +
    ", count " +
    n;

  return (
    <div className="lab">
      <h1>Model lab</h1>
      <p>
        Promise+ · TF-IDF + {m.classifier_class} · {m.class_labels.length}{" "}
        requirement categories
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
          <div key={label}>
            <h2>{v}</h2>
            {label}
          </div>
        ))}
      </div>
      <div className="dual">
        <section>
          <h2>Project-disjoint split</h2>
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
          <h2>Model comparison</h2>
          <p>Mean macro F1 · nested group-aware validation</p>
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
          <h2>Class distribution</h2>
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
      <h2>Confusion matrix</h2>
      <p>
        Held-out counts · actual categories down the left, predictions across
        the top. Darker cells represent a larger share of each row.
      </p>
      <div
        className="matrix"
        tabIndex={0}
        aria-label="Scrollable confusion matrix"
      >
        <table>
          <thead>
            <tr>
              <th>Actual</th>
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
        {m.class_labels.map((c) => c + " · " + m.class_names[c]).join(" / ")}
      </p>
      <h2>Per-class performance</h2>
      <p>
        Held-out test · Support is the number of actual examples in each class.
      </p>
      <div className="matrix" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Precision</th>
              <th>Recall</th>
              <th>F1</th>
              <th>Support</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((c) => {
              const v = e.per_class[c];
              return (
                <tr key={c}>
                  <th>{v.category_name}</th>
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
