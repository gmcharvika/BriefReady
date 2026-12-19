import { useState } from "react";
import { ArrowRight, Check, Search } from "lucide-react";
import {
  comparison,
  conflict,
  type Brief,
  type Model,
  type Requirement,
  type Code,
  type Correction,
} from "./api";
export function Review({
  brief: b,
  model: m,
  approved,
  toggle,
  correct,
  next,
}: {
  brief: Brief;
  model: Model;
  approved: string[];
  toggle: (id: string) => void;
  correct: (c: Correction) => void;
  next: () => void;
}) {
  const [query, Q] = useState(""),
    [category, C] = useState(""),
    [filter, F] = useState("All statuses"),
    [id, select] = useState("");
  const filters: Record<string, (r: Requirement) => boolean> = {
    "All statuses": () => true,
    "Needs review": (r) => r.needs_review,
    "Models disagree": conflict,
    "Models agree": (r) => !!r.gemini_suggested_category && !conflict(r),
    "User corrected": (r) => !!r.user_corrected_category,
    "Human approved": (r) => approved.includes(r.id),
    "Awaiting approval": (r) => !approved.includes(r.id),
    "Open questions": (r) =>
      b.clarification_questions.some(
        (q) => q.status === "open" && q.related_requirement_ids.includes(r.id),
      ),
  };
  const rows = b.requirements.filter(
    (r) =>
      (!category || category === r.effective_category) &&
      filters[filter](r) &&
      [r.id, r.text, r.source_excerpt]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const current = rows.find((r) => id === r.id) || rows[0];
  const n = b.summary.by_effective_category.F || 0;
  return (
    <>
      <small>02 / Classification</small>
      <h1>Requirements review</h1>
      <div className="actions">
        <p>
          {n} functional · {b.summary.total_requirements - n} non-functional ·{" "}
          {b.summary.needs_review_count} need review
        </p>
        <button onClick={next}>
          Clarifications <ArrowRight />
        </button>
      </div>
      <div className="filters">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search requirements"
            placeholder="Search text or ID"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter category"
          value={category}
          onChange={(e) => C(e.target.value)}
        >
          <option value="">All categories</option>
          {m.class_labels.map((c) => (
            <option key={c} value={c}>
              {m.class_names[c]}
            </option>
          ))}
        </select>
        <select
          aria-label="Review status"
          value={filter}
          onChange={(e) => F(e.target.value)}
        >
          {Object.keys(filters).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="columns review">
        <div className="rows">
          {rows.length === 0 && (
            <p>No matches. Change the filters or search.</p>
          )}
          {rows.map((r) => (
            <button
              key={r.id}
              aria-pressed={current === r}
              onClick={() => select(r.id)}
            >
              <small>{r.id}</small>
              <strong>{r.effective_category_name}</strong>
              <div>{r.text}</div>
              <sub className={conflict(r) ? "warn" : ""}>
                ML · {r.ml_prediction.predicted_label} &nbsp; / &nbsp;{" "}
                {comparison(r)} {r.user_corrected_category && " · Corrected"}{" "}
                {approved.includes(r.id) && " · Human approved"}
              </sub>
            </button>
          ))}
        </div>
        {current && (
          <aside
            className="panel"
            key={
              current.id +
              current.effective_category +
              (current.user_correction_reason ?? "")
            }
          >
            <small>{current.id} / Review</small>
            <h3>{current.effective_category_name}</h3>
            <p>ML prediction · {current.ml_prediction.predicted_name}</p>
            <p>
              {current.gemini_suggested_category
                ? "Gemini · " + m.class_names[current.gemini_suggested_category]
                : current.demo_suggested_category
                  ? "Demo rule · " +
                    m.class_names[current.demo_suggested_category]
                  : "No second prediction"}
            </p>
            <p className={conflict(current) ? "warn" : ""}>
              {current.review_reason}{" "}
              {current.user_corrected_category &&
                "User correction · " + current.effective_category_name}
            </p>
            <details>
              <summary>Source evidence</summary>
              <blockquote>{current.source_excerpt}</blockquote>
              <p>{current.extraction_rationale}</p>
            </details>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                correct({
                  requirement_id: current.id,
                  corrected_category: data.get("code") as Code,
                  reason: String(data.get("reason")).trim() || null,
                });
              }}
            >
              <label>
                Correct category
                <select name="code" defaultValue={current.effective_category}>
                  {m.class_labels.map((c) => (
                    <option key={c} value={c}>
                      {m.class_names[c]}
                    </option>
                  ))}
                </select>
              </label>
              <input
                aria-label="Correction reason"
                name="reason"
                maxLength={500}
                defaultValue={current.user_correction_reason || ""}
                placeholder="Reason (optional)"
              />
              <button className="primary">Apply correction</button>
            </form>
            <button
              aria-pressed={approved.includes(current.id)}
              onClick={() => toggle(current.id)}
            >
              <Check />
              {approved.includes(current.id)
                ? "Revoke approval"
                : "Approve requirement"}
            </button>
            <sub>
              Human approval applies to this version in this tab only. Model
              agreement is not approval.
            </sub>
          </aside>
        )}
      </div>
    </>
  );
}
