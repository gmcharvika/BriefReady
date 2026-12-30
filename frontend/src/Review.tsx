import { useWords } from "./language";
import { incomplete } from "./guidance";
import type { PendingCorrection } from "./projectTypes";
import { useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  Search,
  ChevronDown,
  CircleCheck,
  CircleAlert,
  RotateCcw,
} from "lucide-react";
import {
  type Brief,
  type Model,
  type Requirement,
  type Code,
  type Correction,
} from "./api";

function Category({
  b,
  m,
  value,
  change,
}: {
  b: Brief;
  m: Pick<Model, "class_labels" | "class_names">;
  value: string;
  change: (code: string) => void;
}) {
  const w = useWords();
  const menu = useRef<HTMLDetailsElement>(null);
  function close() {
    if (menu.current) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  }
  return (
    <details
      className="category"
      ref={menu}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <summary aria-label={w("Filter category")}>
        {value
          ? value + " · " + w(m.class_names[value as Code])
          : w("All categories")}{" "}
        <ChevronDown />
      </summary>
      <div>
        {["", ...m.class_labels].map((c) => (
          <button
            key={c}
            aria-pressed={value === c}
            onClick={() => {
              change(c);
              close();
            }}
          >
            <em>{c || "All"}</em>
            {c ? w(m.class_names[c as Code]) : w("All categories")}{" "}
            <b>
              {c
                ? b.summary.by_effective_category[c as Code] || 0
                : b.requirements.length}
            </b>
            {value === c && <Check />}
          </button>
        ))}
      </div>
    </details>
  );
}
const suggestion = (r: Requirement) =>
  r.gemini_suggested_category || r.demo_suggested_category;
const differs = (r: Requirement) =>
  !!suggestion(r) && suggestion(r) !== r.ml_prediction.predicted_label;
export function Review({
  guided,
  initialId,
  remember,
  brief: b,
  model: m,
  approved,
  reviewed,
  toggle,
  mark,
  correct,
  corrections,
  editCorrection,
  displayIds,
  next,
  notes,
  note,
  save,
}: {
  guided: boolean;
  initialId: string;
  remember: (id: string) => void;
  brief: Brief;
  model: Pick<Model, "class_labels" | "class_names">;
  approved: string[];
  reviewed: string[];
  toggle: (id: string) => void;
  mark: (id: string) => void;
  corrections: Record<string, PendingCorrection>;
  editCorrection: (id: string, value?: PendingCorrection) => void;
  displayIds: Map<string, string>;
  correct: (c: Correction) => void;
  next: () => void;
  notes: Record<string, string | null>;
  note: (id: string, v: string | null) => void;
  save: (id: string) => void;
}) {
  const w = useWords();
  const [query, Q] = useState(""),
    [category, C] = useState(""),
    [filter, F] = useState("All"),
    [id, select] = useState(initialId);
  const all = b.requirements,
    comparable = all.filter(suggestion),
    disagreements = comparable.filter(differs).length;
  const filters: Record<string, (r: Requirement) => boolean> = {
    All: () => true,
    "Needs review": (r) =>
      !reviewed.includes(r.id) && (r.needs_review || differs(r)),
    Disagree: differs,
    Matched: (r) => !!suggestion(r) && !differs(r),
    Corrected: (r) => !!r.user_corrected_category,
    Approved: (r) => approved.includes(r.id),
    Pending: (r) => !reviewed.includes(r.id),
    "With open questions": (r) =>
      b.clarification_questions.some(
        (q) => q.status === "open" && q.related_requirement_ids.includes(r.id),
      ),
  };
  const rows = all.filter(
    (r) =>
      (!category || category === r.effective_category) &&
      filters[filter](r) &&
      [r.id, displayIds.get(r.id) ?? "", r.text, r.source_excerpt]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const r = rows.find((r) => id === r.id) || rows[0];
  const pending =
    r &&
    (corrections[r.id] ?? {
      code: r.effective_category,
      reason: r.user_correction_reason ?? "",
    });
  const n = b.summary.by_effective_category.F || 0;
  const matched = comparable.length - disagreements;
  const code = (c: Code) => (
    <span className="tag">
      <em title={m.class_names[c]}>{c}</em> {w(m.class_names[c])}
    </span>
  );
  return (
    <>
      <h1>{w("Requirements")}</h1>
      <div className="summary">
        <div className="actions">
          <b>
            {all.length} extracted &nbsp; / &nbsp;{" "}
            <span className={disagreements ? "warn" : ""}>
              {disagreements} disagreement{disagreements === 1 ? "" : "s"}
            </span>
          </b>
          <span>
            {guided ? (
              <>
                {n} {n === 1 ? "action" : "actions"} · {all.length - n}{" "}
                {all.length - n === 1
                  ? "quality or limit"
                  : "qualities or limits"}
              </>
            ) : (
              <>
                {n} functional · {all.length - n} non-functional
              </>
            )}
          </span>
        </div>
        {guided && (
          <p className="plain-help">
            <b>Functional</b> describes what the system does.{" "}
            <b>Non-functional</b> describes qualities or constraints, such as
            speed or security.
          </p>
        )}
        {comparable.length > 0 && (
          <div className="track">
            <progress
              aria-label={w("Matching categories")}
              aria-describedby="agreement-note"
              value={matched}
              max={comparable.length}
            />
            <span>
              {guided
                ? b.mode === "offline_demo"
                  ? "Trained model and demo rules"
                  : "Trained model and AI"
                : b.mode === "offline_demo"
                  ? "ML vs demo"
                  : "ML vs Gemini"}{" "}
              · {Math.round((100 * matched) / comparable.length)}% matched
              <small id="agreement-note">
                Matching labels do not prove accuracy or indicate human
                approval.
              </small>
            </span>
          </div>
        )}
        <div className="actions">
          <span>
            {guided
              ? reviewed.length + " checked (" + approved.length + " accepted)"
              : reviewed.length +
                " reviewed by people (including " +
                approved.length +
                " approved)"}{" "}
            · {all.length - reviewed.length} {w("pending review")}
          </span>
          <button className={guided ? "primary" : undefined} onClick={next}>
            {guided && b.unresolved_questions_count
              ? "Answer " +
                b.unresolved_questions_count +
                (b.unresolved_questions_count === 1
                  ? " question"
                  : " questions")
              : w("Clarifications")}{" "}
            <ArrowRight />
          </button>
        </div>
      </div>
      <div className="review">
        <div>
          <div className="filters">
            <label>
              <Search />
              <input
                type="search"
                aria-label="Search requirements"
                placeholder={w("Search requirements…")}
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
            </label>
            <Category b={b} m={m} value={category} change={C} />
            <button
              disabled={!category && !query && filter === "All"}
              onClick={() => {
                C("");
                Q("");
                F("All");
              }}
            >
              <RotateCcw /> Reset
            </button>
          </div>
          <div
            className="segments"
            role="group"
            aria-label={w("Review status")}
          >
            {Object.keys(filters).map((x) => (
              <button key={x} aria-pressed={filter === x} onClick={() => F(x)}>
                {w(x)} ({all.filter(filters[x]).length})
              </button>
            ))}
          </div>
          <div className="rows">
            <div className="row">
              <span>ID</span>
              <span>{w("Requirement")}</span>
              <span>{w("ML prediction / suggestion")}</span>
              <span>{w("Match / review")}</span>
            </div>
            {!rows.length && (
              <p>{w("No matches. Change the filters or search.")}</p>
            )}
            {rows.map((x) => (
              <button
                className="row"
                key={x.id}
                aria-pressed={r === x}
                onClick={() => {
                  select(x.id);
                  remember(x.id);
                }}
              >
                <span>{displayIds.get(x.id)}</span>
                <span>{x.text}</span>
                <span>
                  {code(x.ml_prediction.predicted_label)}
                  {differs(x) && (
                    <span className="warn">{code(suggestion(x)!)}</span>
                  )}
                  {x.user_corrected_category && (
                    <sub>
                      {w("User correction →")} {x.user_corrected_category}
                    </sub>
                  )}
                </span>
                <span>
                  {differs(x) ? (
                    <span className="warn">
                      <CircleAlert /> {w("Disagree")}
                    </span>
                  ) : suggestion(x) ? (
                    <span className="good">
                      <CircleCheck /> {w("Matched")}
                    </span>
                  ) : (
                    w("ML only")
                  )}
                  <sub>
                    {w(
                      approved.includes(x.id)
                        ? "Approved"
                        : reviewed.includes(x.id)
                          ? "Reviewed"
                          : x.needs_review
                            ? "Needs review"
                            : "Pending",
                    )}
                  </sub>
                </span>
              </button>
            ))}
          </div>
        </div>
        {r && (
          <aside
            data-walk="prediction"
            className="inspector"
            key={r.id + r.effective_category + (r.user_correction_reason ?? "")}
          >
            <div className="actions">
              <h2>{displayIds.get(r.id)}</h2>
              {reviewed.includes(r.id) ? (
                <b className="good">
                  {w(approved.includes(r.id) ? "Human approved" : "Reviewed")}
                </b>
              ) : (
                (r.needs_review || differs(r)) && (
                  <b className="warn">{w("Needs review")}</b>
                )
              )}
            </div>
            <div className="pair">
              {w("ML prediction")} {code(r.ml_prediction.predicted_label)}
            </div>
            {suggestion(r) && (
              <div className="pair">
                {w(
                  r.demo_suggested_category
                    ? "Demo suggestion"
                    : "Gemini suggestion",
                )}{" "}
                {code(suggestion(r)!)}
              </div>
            )}
            {guided && (
              <p className="plain-help">
                Our model suggests a type based on the words in this statement.{" "}
                {r.gemini_suggested_category
                  ? "Gemini gives a separate AI suggestion. "
                  : r.demo_suggested_category
                    ? "The demo suggestion is simulated. "
                    : ""}
                {suggestion(r) &&
                  (differs(r)
                    ? "The labels differ. Check which fits the source."
                    : "Matching labels can still be wrong.")}
              </p>
            )}
            {r.user_corrected_category && (
              <div className="pair">
                {w("User correction ·")} {w(r.effective_category_name)}
                <em>{r.user_corrected_category}</em>
              </div>
            )}
            {displayIds.get(r.id) !== r.id && <sub>Source ID {r.id}</sub>}
            <details open>
              <summary>{w("Source evidence")}</summary>
              {guided && (
                <p className="plain-help">
                  This source excerpt shows the original wording behind the
                  requirement.
                </p>
              )}
              <blockquote>{r.source_excerpt}</blockquote>
            </details>
            {b.clarification_questions
              .filter((q) => q.related_requirement_ids.includes(r.id))
              .map((q) => (
                <div key={q.id}>
                  <b>
                    {q.id} · {q.question}
                  </b>
                  {q.user_answer ? (
                    <p>{q.user_answer}</p>
                  ) : notes[q.id] === null ? (
                    <button onClick={() => note(q.id, "")}>Answer now</button>
                  ) : (
                    <>
                      <textarea
                        aria-label={"Answer " + q.id}
                        rows={2}
                        placeholder="Type your answer…"
                        maxLength={2000}
                        value={notes[q.id] ?? ""}
                        onChange={(e) => note(q.id, e.target.value)}
                      />
                      {incomplete(notes[q.id]) && (
                        <p>
                          Suggested draft. Replace all marked parts before
                          saving.
                        </p>
                      )}
                      {b.mode === "live_gemini" && (
                        <p>
                          This records your answer without changing the wording
                          or closing gaps.
                        </p>
                      )}
                      <div className="actions">
                        <button onClick={() => note(q.id, null)}>Skip</button>
                        <button
                          className="primary"
                          disabled={
                            !notes[q.id]?.trim() ||
                            incomplete(notes[q.id]) ||
                            b.confirmed_answers.length >= 100
                          }
                          onClick={() => save(q.id)}
                        >
                          {w("Save answer")}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                correct({
                  requirement_id: r.id,
                  corrected_category: data.get("code") as Code,
                  reason: String(data.get("reason")).trim() || null,
                });
              }}
            >
              <label>
                {w("Correct category")}
                {guided && (
                  <span className="plain-help">
                    Choose a better label if needed. Your correction keeps the
                    original prediction visible.
                  </span>
                )}
                <select
                  data-walk="correct"
                  name="code"
                  value={pending.code}
                  onChange={(e) =>
                    editCorrection(r.id, {
                      ...pending,
                      code: e.target.value as Code,
                    })
                  }
                >
                  {m.class_labels.map((c) => (
                    <option key={c} value={c}>
                      {c} · {w(m.class_names[c])}
                    </option>
                  ))}
                </select>
              </label>
              <input
                aria-label={w("Correction reason")}
                name="reason"
                maxLength={500}
                value={pending.reason}
                onChange={(e) =>
                  editCorrection(r.id, { ...pending, reason: e.target.value })
                }
                placeholder={w("Reason (optional)")}
              />
              <button>{w("Apply correction")}</button>
              {corrections[r.id] && (
                <>
                  <p role="status">
                    This change is still a draft. Apply it or discard it before
                    accepting the requirement.
                  </p>
                  <button type="button" onClick={() => editCorrection(r.id)}>
                    {w("Discard correction")}
                  </button>
                </>
              )}
            </form>
            <div className="actions">
              <button
                data-walk="review"
                disabled={approved.includes(r.id) || !!corrections[r.id]}
                onClick={() => mark(r.id)}
              >
                {w(reviewed.includes(r.id) ? "Undo review" : "Mark reviewed")}
              </button>
              <button
                className="primary"
                disabled={!!corrections[r.id] && !approved.includes(r.id)}
                onClick={() => toggle(r.id)}
              >
                <Check />
                {w(
                  approved.includes(r.id)
                    ? "Revoke approval"
                    : "Approve requirement",
                )}
              </button>
            </div>
            {guided ? (
              <p className="plain-help">
                {approved.includes(r.id)
                  ? "Approved means a person accepted this version."
                  : reviewed.includes(r.id)
                    ? "Checked means you looked it over. Accept only if this version is right."
                    : "Check the original words first. Mark as checked records your review. Accept only if this version is right."}{" "}
                Save the project to keep decisions.
              </p>
            ) : (
              <sub>
                Save the project to keep review decisions for this version.
              </sub>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
