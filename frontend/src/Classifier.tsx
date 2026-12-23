import { useWords } from "./language";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Copy, Download, ListPlus, X } from "lucide-react";
import { api, AccessRequired, type Code } from "./api";
import { checkSafeText } from "./project";
import { names } from "./projectTypes";
import {
  parseStatements,
  matchResults,
  explanations,
  group,
  exportRows,
  type Scratchpad,
} from "./classification";
import comparison from "./labComparison.json";
import "./classifier.css";

const sample = [
  "Students can reserve a book online.",
  "Search results must appear within two seconds.",
  "Only administrators can change access permissions.",
];
export function Classifier({
  value,
  save,
  ready,
  unlock,
  lab,
}: {
  value: Scratchpad;
  save: (state: Scratchpad) => void;
  ready: boolean;
  unlock: () => void;
  lab: () => void;
}) {
  const w = useWords();
  const { input, results } = value;
  const { items, error } = parseStatements(input);
  const [busy, setBusy] = useState(false);
  const [issue, showError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [notice, notify] = useState("");
  const [category, filter] = useState("");
  const [query, search] = useState("");
  const task = useRef<AbortController | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => task.current?.abort(), []);
  function reset() {
    filter("");
    search("");
    setCancelled(false);
    showError("");
    notify("");
  }
  function edit(input: string) {
    reset();
    save({ input, results: [] });
  }
  async function classify() {
    if (busy || error || !items.length || !ready) return;
    reset();
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    try {
      const statements = items.map((r) => r.text);
      checkSafeText(input);
      const response = await api.classify(controller.signal, statements);
      if (controller.signal.aborted) return;
      const rows = matchResults(items, response);
      save({ input, results: rows });
      requestAnimationFrame(() => heading.current?.focus());
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof AccessRequired) unlock();
      showError(
        e instanceof TypeError
          ? "Could not reach the classifier. Check your connection and retry."
          : e instanceof Error
            ? e.message
            : "Classification failed. Please try again.",
      );
    } finally {
      if (!controller.signal.aborted) {
        task.current = null;
        setBusy(false);
      }
    }
  }
  const functional = results.filter((r) => r.code === "F").length;
  const counts = new Map<Code, number>();
  for (const { code } of results) counts.set(code, (counts.get(code) ?? 0) + 1);
  const visible = results.filter(
    (r) =>
      (!category ||
        category === r.code ||
        (category === "other" && r.code !== "F")) &&
      r.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function download() {
    const blob = new Blob(["\uFEFF", exportRows(visible, "csv")], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "briefready-predictions.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    notify("CSV download started for " + visible.length + " rows.");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(exportRows(visible, "clipboard"));
      notify("Copied " + visible.length + " rows with headings.");
    } catch {
      notify(
        "Clipboard unavailable. Select the table text or download the CSV.",
      );
    }
  }
  return (
    <div className="classifier">
      <header>
        <h1>{w("Requirement classifier")}</h1>
        <p>
          Predict a category for one statement or a list. The saved model reads
          each line independently. No Gemini calls or project changes.
        </p>
      </header>
      <div className="columns">
        <section>
          <div className="class-title">
            <label htmlFor="statements">{w("Requirement statements")}</label>
            <button
              disabled={busy}
              onClick={() => {
                edit([input.trimEnd(), ...sample].filter(Boolean).join("\n"));
                editor.current?.focus();
              }}
            >
              <ListPlus /> Add examples
            </button>
          </div>
          <div className="paper">
            <textarea
              id="statements"
              ref={editor}
              value={input}
              disabled={busy}
              aria-invalid={!!error}
              aria-describedby="class-help class-error"
              placeholder="Customers can track the delivery of an order."
              onChange={(e) => edit(e.target.value)}
            />
            <footer>
              <span>One per line · Blank lines skipped</span>
              <b>{error ? "Check input" : items.length + " / 50"}</b>
            </footer>
          </div>
          <p id="class-help">
            Up to 1,000 characters per statement and 12,000 total. Input stays
            out of project files and clears on reload.
          </p>
          <div id="class-error" role="alert">
            {error || issue}
          </div>
          <div className="actions">
            <button
              disabled={busy || !input}
              onClick={() => {
                edit("");
                editor.current?.focus();
              }}
            >
              Clear
            </button>
            {busy ? (
              <button
                onClick={() => {
                  task.current?.abort();
                  task.current = null;
                  setBusy(false);
                  setCancelled(true);
                }}
              >
                <X /> Cancel
              </button>
            ) : (
              <button
                className="primary"
                disabled={!ready || !!error || !items.length}
                onClick={classify}
              >
                {w("Classify")}{" "}
                {items.length > 1 ? items.length + " statements" : "statement"}{" "}
                <ArrowRight />
              </button>
            )}
          </div>
          <p role="status">
            {busy
              ? items.length === 1
                ? "Classifying one statement…"
                : "Classifying " + items.length + " statements…"
              : !ready
                ? w("Connect to the API to classify statements.")
                : cancelled
                  ? "Classification cancelled."
                  : ""}
          </p>
        </section>
        <aside className="mode">
          <h2>{w("Reading a prediction")}</h2>
          <p>
            <b>Functional</b> describes what software does.{" "}
            <b>Non-functional</b> covers qualities or constraints, such as speed
            or security.
          </p>
          <p>
            Review Legal requirements yourself. In checks on separate training
            projects, the original model missed all {comparison.legalRows} Legal
            examples. Rare categories such as Fault Tolerance and Scalability
            also had few examples.
          </p>
          <p>
            These are predictions. The model has no calibrated confidence
            percentages.
          </p>
          <button onClick={lab}>
            {w("See Model Lab evidence")} <ArrowRight />
          </button>
        </aside>
      </div>
      {!!results.length && (
        <section className="predictions" aria-label={w("Predictions")}>
          <h2 ref={heading} tabIndex={-1}>
            {results.length}{" "}
            {results.length === 1 ? "prediction" : "predictions"}
          </h2>
          <div className="class-totals">
            <b>{functional} functional</b>
            <span>{results.length - functional} non-functional</span>
          </div>
          <ul aria-label={w("Category distribution")}>
            {[...counts].map(([code, n]) => (
              <li key={code}>
                {w(names[code])} <b>{n}</b>
              </li>
            ))}
          </ul>
          <div className="class-filter">
            <label>
              {w("Filter by category")}
              <select
                value={category}
                onChange={(e) => {
                  filter(e.target.value);
                  notify("");
                }}
              >
                <option value="">{w("All categories")}</option>
                <option value="other">{w("All non-functional")}</option>
                {[...counts.keys()].map((c) => (
                  <option value={c} key={c}>
                    {w(names[c])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Find a statement
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  notify("");
                }}
              />
            </label>
            <button disabled={!visible.length} onClick={copy}>
              <Copy /> Copy rows
            </button>
            <button disabled={!visible.length} onClick={download}>
              <Download /> Export CSV
            </button>
          </div>
          <p role="status">
            Showing {visible.length} of {results.length}. Copy and CSV include
            only visible rows. {notice}
          </p>
          {visible.length ? (
            <div
              className="class-table"
              tabIndex={0}
              role="region"
              aria-label="Scrollable predictions"
            >
              <table>
                <caption>
                  Saved model predictions · Category meanings describe the
                  labels.
                </caption>
                <thead>
                  <tr>
                    {[
                      "Line",
                      "Statement",
                      "Type",
                      "Predicted category",
                      "What it means",
                    ].map((h) => (
                      <th key={h} scope="col">
                        {w(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.line}>
                      <th scope="row">{row.line}</th>
                      <td>
                        <b className="compact-category" aria-hidden="true">
                          {w(names[row.code])}
                        </b>
                        {row.text}
                      </td>
                      <td>{group(row.code)}</td>
                      <td>
                        <b>{w(names[row.code])}</b> ({row.code})
                      </td>
                      <td>{explanations[row.code]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>
              No matching statements. Clear the search or choose another
              category.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
