import { useWords } from "./language";
import { useMemo, useState } from "react";
import { ScanSearch, ArrowRight, RotateCcw, X } from "lucide-react";
import { quality, rules, findingKey, type QualityRow } from "./quality";
import { names, type Project, type QualityDismissal } from "./projectTypes";
import { studioData } from "./criteria";
import { serialize } from "./project";
import "./cockpit.css";

type Rule = QualityDismissal["rule"];
const has = (row: QualityRow, ...keys: Rule[]) =>
  row.findings.some((f) => !f.dismissed && keys.includes(f.record.rule));
const mismatch = ({ r }: QualityRow) =>
  !!r.gemini_suggested_category &&
  r.gemini_suggested_category !== r.ml_prediction.predicted_label;
export function Quality({
  criteria,
  tests,
  initialId,
  project,
  update,
  start,
}: {
  tests: (id: string) => void;
  criteria: (id: string) => void;
  initialId: string;
  project: Project;
  update: (p: Project) => void;
  start: () => void;
}) {
  const w = useWords();
  const { rows, questions, unlinked } = useMemo(
    () => quality(project),
    [project],
  );
  const studio = useMemo(() => studioData(project), [project]);
  const [metric, select] = useState(
    initialId === "#pending"
      ? "Human reviewed"
      : initialId === "#coverage"
        ? "Test coverage"
        : "",
  );
  const [inverse, invert] = useState(initialId.startsWith("#"));
  const [query, search] = useState(initialId.startsWith("#") ? "" : initialId);
  const [rule, filter] = useState("");
  const [state, status] = useState("all");
  const [message, announce] = useState("");
  const [limit, show] = useState(10);
  const [error, fail] = useState("");
  if (!rows.length)
    return (
      <div className="cockpit">
        <h1>{w("Quality cockpit")}</h1>
        <div className="q-empty">
          <ScanSearch size={32} />
          <h2>{w("No requirements yet")}</h2>
          <p>
            Analyze a description or open a saved project to review wording,
            evidence and test coverage.
          </p>
          <button className="primary" onClick={start}>
            {w("Go to workspace")} <ArrowRight />
          </button>
        </div>
      </div>
    );
  const metrics: {
    label: string;
    hint: string;
    match: (row: QualityRow) => boolean;
    total?: number;
    count?: number;
    positive?: boolean;
  }[] = [
    {
      label: "Clarity flags",
      hint: "Requirements with active subjective wording, actor, action or compound suggestions.",
      match: (r) => has(r, "vague", "actor", "action", "compound"),
    },
    {
      label: "Testability flags",
      hint: "Requirements with an active target or acceptance criterion suggestion. Dismissal hides a flag but supplies no evidence.",
      match: (r) => has(r, "target", "criteria"),
    },
    {
      label: "Source matched",
      hint: "Requirements whose excerpt occurs in the submitted description, ignoring case and repeated spaces. A match cannot establish accuracy.",
      match: (r) => r.sourced,
      positive: true,
    },
    {
      label: "Open questions",
      hint: "Unanswered questions across the brief. A question can link to several requirements directly or through gaps. Unlinked questions appear separately.",
      match: (r) => !!r.linked.length,
      count: questions.length,
      total: project.brief!.clarification_questions.length,
    },
    {
      label: "Model differences",
      hint: "Different saved ML and Gemini labels among requirements with both predictions, even after corrections. Demo suggestions are excluded.",
      match: mismatch,
      total: rows.filter((x) => x.r.gemini_suggested_category).length,
    },
    {
      label: "Human reviewed",
      hint: "Requirements marked reviewed or approved by a person for the current revision.",
      match: (r) => r.review !== "pending",
      positive: true,
    },
    {
      label: "Approved",
      hint: "Requirements explicitly approved for the current revision.",
      match: (r) => r.review === "approved",
      positive: true,
    },
    {
      label: "Test coverage",
      hint: "Requirements with at least one current approved criterion and an approved test for every such criterion. This measures links, not test execution.",
      match: (r) => r.covered,
      positive: true,
    },
  ];
  const selected = metrics.find((m) => m.label === metric);
  const term = query.trim().toLowerCase();
  const exact = rows.find((x) => x.displayId.toLowerCase() === term);
  const matches = (f: QualityRow["findings"][number]) =>
    (!rule || rule === f.record.rule) &&
    (state === "all" || f.dismissed === (state === "dismissed"));
  const visible = rows.filter(
    (x) =>
      (!selected || selected.match(x) !== inverse) &&
      (!term ||
        (exact
          ? x === exact
          : [
              x.displayId,
              x.r.text,
              x.source,
              ...x.linked.map((q) => q.question),
            ].some((t) => t.toLowerCase().includes(term)))) &&
      ((!rule && state === "all") || x.findings.some(matches)),
  );
  function choose(label: string) {
    select(label);
    invert(false);
    search("");
    filter("");
    status("all");
    show(10);
    announce("");
  }
  function toggle(d: QualityDismissal, restore: boolean) {
    const dismissals = restore
      ? project.dismissals.filter((v) => findingKey(v) !== findingKey(d))
      : [...project.dismissals, d];
    const next = {
      ...project,
      dismissals,
      updatedAt: new Date().toISOString(),
    };
    try {
      serialize(next);
      update(next);
      fail("");
      announce(
        restore
          ? "Suggestion restored."
          : "Dismissed for this revision. Choose Dismissed to restore.",
      );
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to save this decision.");
    }
  }
  return (
    <div className="cockpit">
      <h1>{w("Quality cockpit")}</h1>
      <p>
        {w(
          "Review suggestions for the current brief. These local checks can miss issues and flag valid wording. Draft edits are excluded.",
        )}
      </p>
      <div className="q-grid" role="group" aria-label="Inspect project counts">
        {metrics.map((m) => {
          const n = m.count ?? rows.filter(m.match).length,
            total = m.total ?? rows.length;
          return (
            <button
              key={m.label}
              aria-pressed={metric === m.label}
              aria-controls="q-list"
              className={m.positive ? "q-positive" : ""}
              onClick={() => choose(metric === m.label ? "" : m.label)}
            >
              <span>{w(m.label)}</span>
              <strong>
                {total ? (
                  <>
                    {n} <small>of {total}</small>
                  </>
                ) : (
                  <small>Not applicable</small>
                )}
              </strong>
              <span className="q-track" aria-hidden="true">
                <span
                  style={{ width: (total ? (n / total) * 100 : 0) + "%" }}
                />
              </span>
            </button>
          );
        })}
      </div>
      <div id="q-list">
        <div className="q-title">
          <h2>
            {inverse
              ? metric === "Human reviewed"
                ? "Awaiting human review"
                : metric === "Test coverage"
                  ? "Without test coverage"
                  : "Outside this count"
              : w(metric || "All requirements")}
          </h2>
          <button onClick={() => choose("")}>Reset filters</button>
        </div>
        <p>
          {inverse && metric === "Human reviewed"
            ? "These requirements still need human review on their current revision."
            : inverse && metric === "Test coverage"
              ? "These requirements lack approved criteria or approved test links for one or more current criteria."
              : ((selected && w(selected.hint)) ??
                "Choose a count to inspect it. Counts use current requirements unless labelled questions or model differences. Each requirement counts once per measure.")}
        </p>
        {selected?.positive && (
          <button
            aria-pressed={inverse}
            onClick={() => {
              invert(!inverse);
              show(10);
            }}
          >
            {inverse
              ? "Show matching requirements"
              : "Show requirements outside this count"}
          </button>
        )}
        <div className="q-controls">
          <label>
            Find text or ID
            <input
              type="search"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                show(10);
              }}
            />
          </label>
          <label>
            {w("Rule")}
            <select
              value={rule}
              onChange={(e) => {
                filter(e.target.value);
                show(10);
              }}
            >
              <option value="">{w("All rules")}</option>
              {Object.entries(rules).map(([id, [label]]) => (
                <option key={id} value={id}>
                  {w(label)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Suggestions
            <select
              value={state}
              onChange={(e) => {
                status(e.target.value);
                show(10);
                if (e.target.value === "dismissed") {
                  select("");
                  invert(false);
                }
              }}
            >
              <option value="all">{w("All states")}</option>
              <option value="active">Active</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </label>
        </div>
        <p role="status">
          {visible.length} matching requirements. {message}
        </p>
        {error && <p role="alert">{w(error)}</p>}
        {metric === "Open questions" &&
          unlinked
            .filter((q) => q.question.toLowerCase().includes(term))
            .map((q) => (
              <p className="q-general" key={q.id}>
                Project question · {q.question}
              </p>
            ))}
        {!visible.length && (
          <p className="q-empty">
            {selected?.total === 0
              ? "No comparable records for this measure."
              : "No requirements match this view."}
          </p>
        )}
        {visible.slice(0, limit).map((x) => (
          <section
            className="q-item"
            key={x.subject.uuid}
            aria-label={x.displayId}
          >
            <div className="q-title">
              <b>
                {x.displayId} · {w(x.r.effective_category_name)}
              </b>
              <span>
                {w(
                  x.review === "pending"
                    ? "Awaiting review"
                    : x.review === "approved"
                      ? "Approved"
                      : "Reviewed",
                )}
              </span>
            </div>
            <h3>{x.r.text}</h3>
            <p>
              Source {x.sourced ? "matched" : "unverified"} ·{" "}
              {x.source || "No excerpt"}
            </p>
            <p>
              {x.criteria.length} approved criteria ·{" "}
              {x.criteria.filter((c) => c.tests.length).length} with linked
              approved tests
            </p>
            {x.criteria.length > 0 && !studio.targeted(x.subject.uuid) && (
              <p>
                No approved numeric target detected. Is the result directly
                observable?
              </p>
            )}
            <button onClick={() => tests(x.subject.uuid)}>
              Tests for {x.displayId}
            </button>
            <button onClick={() => criteria(x.subject.uuid)}>
              {w("Criteria")} for {x.displayId}
            </button>
            {x.r.gemini_suggested_category && (
              <p>
                ML · {w(x.r.ml_prediction.predicted_name)} / Gemini ·{" "}
                {w(names[x.r.gemini_suggested_category])}
              </p>
            )}
            {x.linked.map((q) => (
              <p key={q.id} className="q-general">
                Open · {q.question}
              </p>
            ))}
            {!x.findings.length && (
              <p>No suggestions from the current checks.</p>
            )}
            {x.findings
              .filter(matches)
              .map(({ record, reason, dismissed, relatedId }) => {
                const [label, tip] = rules[record.rule];
                return (
                  <div
                    className={"q-note" + (dismissed ? " muted-note" : "")}
                    key={findingKey(record)}
                  >
                    <div>
                      <b>
                        {w(label)}
                        {dismissed ? " · Dismissed" : ""}
                      </b>
                      <p>{reason}</p>
                      <p>{w(tip)}</p>
                    </div>
                    <button
                      aria-label={
                        (dismissed ? "Restore " : "Dismiss ") +
                        w(label) +
                        " for " +
                        x.displayId +
                        (relatedId ? " and " + relatedId : "")
                      }
                      onClick={() => toggle(record, dismissed)}
                    >
                      {dismissed ? <RotateCcw /> : <X />}
                      {dismissed ? "Restore" : "Dismiss"}
                    </button>
                  </div>
                );
              })}
          </section>
        ))}
        {visible.length > limit && (
          <button onClick={() => show(limit + 10)}>
            Show more requirements
          </button>
        )}
      </div>
    </div>
  );
}
