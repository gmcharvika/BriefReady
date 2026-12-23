import { useWords } from "./language";
import { useMemo, useState } from "react";
import { ArrowRight, History as Clock, RotateCcw } from "lucide-react";
import { traceEvents } from "./trace";
import { types } from "./graph";
import { restore } from "./project";
import { timeline, type Entry } from "./revisions";
import type { Project, ProjectEvent, RequirementVersion } from "./projectTypes";
import "./history.css";

const labels = {
  import: "Imported state",
  analysis: "Analysis",
  clarification: "Clarification",
  correction: "Category correction",
  trace: "Traceability review",
  application: "Applied proposal",
  review: "Human review",
  restore: "Restoration",
};
const states = {
  pending: "Review required",
  reviewed: "Reviewed",
  approved: "Human approved",
};
const modes = {
  offline_demo: "Offline demo",
  ml_only: "ML only",
  live_gemini: "Live Gemini",
};
const date = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});
function When({ event }: { event: ProjectEvent }) {
  return event.at ? (
    <time dateTime={event.at}>{date.format(new Date(event.at))}</time>
  ) : (
    <>Earlier date unknown</>
  );
}

function changes({ event, before, after }: Entry) {
  if (!before) return [event.source === "import" ? "Imported state" : "Added"];
  const old = before.version,
    next = after.version;
  const a = old.requirement,
    b = next.requirement;
  const tags: string[] = [];
  if (a.text !== b.text) tags.push("Wording");
  if (
    a.effective_category !== b.effective_category ||
    a.user_corrected_category !== b.user_corrected_category ||
    a.user_correction_reason !== b.user_correction_reason ||
    a.gemini_suggested_category !== b.gemini_suggested_category ||
    a.ml_prediction.predicted_label !== b.ml_prediction.predicted_label ||
    a.demo_suggested_category !== b.demo_suggested_category
  )
    tags.push("Category");
  if (
    JSON.stringify(old.questions) !== JSON.stringify(next.questions) ||
    JSON.stringify(old.gapIds) !== JSON.stringify(next.gapIds)
  )
    tags.push("Clarification");
  if (before.review !== after.review) tags.push("Review");
  if (event.source === "restore" && event.id === after.versionId)
    tags.push("Restored");
  return tags.length ? tags : ["Details"];
}

// Word-level longest common subsequence. API wording is bounded at 1,000 characters.
function markedText(oldText: string, newText: string) {
  const a = oldText.split(/(\s+)/),
    b = newText.split(/(\s+)/);
  const lengths = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] =
        a[i] === b[j]
          ? 1 + lengths[i + 1][j + 1]
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  const removed = new Set<number>(),
    added = new Set<number>();
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (
      j === b.length ||
      (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])
    )
      removed.add(i++);
    else added.add(j++);
  }
  return [
    a.map((t, n) => (removed.has(n) ? <del key={n}>{t}</del> : t)),
    b.map((t, n) => (added.has(n) ? <ins key={n}>{t}</ins> : t)),
  ];
}

function Comparison({
  before,
  after,
  left = "Before",
  right = "After",
}: {
  before?: Entry["after"];
  after: Entry["after"];
  left?: string;
  right?: string;
}) {
  const w = useWords();
  const old = before?.version.requirement,
    next = after.version.requirement;
  const words =
    old && old.text !== next.text ? markedText(old.text, next.text) : null;
  const questionIds = new Set(
    [...(before?.version.questions ?? []), ...after.version.questions].map(
      (q) => q.id,
    ),
  );
  return (
    <>
      {old && old.effective_category !== next.effective_category && (
        <p className="history-category">
          Category changed from {old.effective_category_name} to{" "}
          {next.effective_category_name}
        </p>
      )}
      {words && (
        <p className="history-hint">
          Removed words are struck through. Added words are underlined.
        </p>
      )}
      <div className="history-pair">
        {[before, after].map((state, i) => {
          if (!state) return null;
          const r = state.version.requirement;
          return (
            <section key={i}>
              <h3>{i ? right : left}</h3>
              <div className="history-meta">
                {labels[state.recorded.source]} ·{" "}
                <When event={state.recorded} />
              </div>
              <p className="history-text">{words ? words[i] : r.text}</p>
              <dl>
                <dt>{w("Category")}</dt>
                <dd>
                  {r.effective_category_name} ({r.effective_category})
                </dd>
                <dt>{w("ML prediction")}</dt>
                <dd>{r.ml_prediction.predicted_name}</dd>
                {r.gemini_suggested_category && (
                  <>
                    <dt>{w("Gemini suggestion")}</dt>
                    <dd>{r.gemini_suggested_category_name}</dd>
                  </>
                )}
                {r.demo_suggested_category && (
                  <>
                    <dt>{w("Demo suggestion")}</dt>
                    <dd>{r.demo_suggested_category}</dd>
                  </>
                )}
                {r.gemini_suggested_category && (
                  <>
                    <dt>{w("Model comparison")}</dt>
                    <dd>
                      {r.gemini_suggested_category ===
                      r.ml_prediction.predicted_label
                        ? "Models agree"
                        : "Models disagree"}
                    </dd>
                  </>
                )}
                <dt>Correction</dt>
                <dd>
                  {r.user_corrected_category ?? "None"}{" "}
                  {r.user_correction_reason}
                </dd>
                <dt>{w("Human review")}</dt>
                <dd>{w(states[state.review])}</dd>
              </dl>
              {[...questionIds].map((id) => {
                const q = state.version.questions.find((q) => q.id === id);
                const other = (i ? before : after)?.version.questions.find(
                  (q) => q.id === id,
                );
                const changed = before && q?.user_answer !== other?.user_answer;
                return (
                  <div className="history-answer" key={id}>
                    <strong>{q?.question ?? other?.question}</strong>
                    <p>
                      {changed && (
                        <b>{i ? "Updated answer" : "Previous answer"} · </b>
                      )}
                      {q
                        ? (q.user_answer ?? "Awaiting an answer")
                        : "Not yet asked"}
                    </p>
                  </div>
                );
              })}
              {!!state.version.gapIds.length && (
                <p>Open gaps · {state.version.gapIds.join(", ")}</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function selectable(project: Project) {
  const history = project.history;
  const changesByEvent = traceEvents(project);
  const { heads, entries } = timeline(history);
  const numbers = new Map<string, number>();
  const counts = new Map<string, number>();
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const { event, after } = entry;
    const id = after.version.uuid;
    if (event.id === after.versionId) {
      const number = (counts.get(id) ?? 0) + 1;
      counts.set(id, number);
      numbers.set(event.id + id, number);
    }
    const group = groups.get(event.id) ?? [];
    group.push(entry);
    groups.set(event.id, group);
  }
  const rows = history
    .flatMap((event) => {
      const list: {
        event: ProjectEvent;
        entry?: Entry;
        key: string;
        tags: string[];
      }[] = (groups.get(event.id) ?? []).map((entry) => ({
        event,
        entry,
        key: event.id + entry.after.version.uuid,
        tags: changes(entry),
      }));
      const record = changesByEvent.get(event.id);
      if (record)
        list.push({
          event,
          key: event.id + "record",
          tags: [
            record.edit.content.kind === "test"
              ? "Test case"
              : record.edit.content.kind === "impact"
                ? "Proposal"
                : record.edit.content.kind === "relationship"
                  ? "Relationship"
                  : "Criterion",
          ],
        });
      if (event.generalQuestions.length)
        list.push({ event, key: event.id, tags: ["Clarification"] });
      return list;
    })
    .reverse();
  return { rows, heads, numbers, changesByEvent };
}

export function ProjectHistory({
  initial,
  project,
  apply,
}: {
  project: Project;
  initial: string;
  apply: (before: Project, after: Project) => void;
}) {
  const w = useWords();
  const { rows, heads, numbers, changesByEvent } = useMemo(
    () => selectable(project),
    [project.history],
  );
  const [requirement, filter] = useState("");
  const [kind, setKind] = useState("");
  const [selected, select] = useState(
    rows.find((r) => r.event.id === initial)?.key ?? "",
  );
  const [compare, setCompare] = useState(false);
  const [preview, setPreview] = useState<Project>();
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(
    Math.max(40, 1 + rows.findIndex((r) => r.event.id === initial)),
  );
  const visible = rows.filter(
    (r) =>
      (!requirement ||
        r.entry?.after.version.uuid === requirement ||
        (!r.entry &&
          changesByEvent
            .get(r.event.id)
            ?.edit.requirements.some((a) => a.uuid === requirement))) &&
      (!kind || r.tags.includes(kind)),
  );
  const row = visible.find((r) => r.key === selected) ?? visible[0];
  const criterion = row && changesByEvent.get(row.event.id);
  const entry = row?.entry;
  const version = entry?.after.version;
  const current = version && heads.get(version.uuid);
  const active = project.identities.some((i) => i.uuid === version?.uuid);
  const historical =
    entry && current && current.versionId !== entry.after.versionId;
  const number = (v: RequirementVersion, id: string) =>
    numbers.get(id + v.uuid);
  function pick(key = "") {
    select(key);
    setCompare(false);
    setError("");
  }
  const restoreEntries = preview
    ? timeline(preview.history).entries.filter(
        (e) => e.event.id === preview.headRevisionId,
      )
    : [];
  return (
    <div className="history">
      <header>
        <h1>{w("Project history")}</h1>
        <p>
          Compare versions and review decisions. Save your project file to keep
          this history.
        </p>
      </header>
      {!rows.length ? (
        <section className="history-empty">
          <Clock />
          <h2>No changes yet</h2>
          <p>
            Analyze your description in {w("Workspace")} to start recording
            requirements. Draft edits stay out of the timeline.
          </p>
        </section>
      ) : (
        <>
          <div className="history-filters">
            <label>
              {w("Requirement")}
              <select
                value={requirement}
                onChange={(e) => {
                  filter(e.target.value);
                  pick();
                  setLimit(40);
                }}
              >
                <option value="">{w("All requirements")}</option>
                {[...heads.values()].map(({ version: v }) => (
                  <option value={v.uuid} key={v.uuid}>
                    {v.displayId} · {v.requirement.text.slice(0, 60)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {w("Change type")}
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  pick();
                  setLimit(40);
                }}
              >
                <option value="">All changes</option>
                {[...new Set(rows.flatMap((r) => r.tags))].sort().map((tag) => (
                  <option key={tag} value={tag}>
                    {w(tag)}
                  </option>
                ))}
              </select>
            </label>
            {(kind || requirement) && (
              <button
                onClick={() => {
                  filter("");
                  setKind("");
                  pick();
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          {!row ? (
            <p role="status">
              No changes match these filters. Try another requirement or clear
              the filters.
            </p>
          ) : (
            <div className="history-layout">
              <section aria-label={w("Timeline")}>
                <p className="history-hint">
                  {visible.length} {visible.length === 1 ? "entry" : "entries"}{" "}
                  · Newest first
                </p>
                <ol>
                  {visible.slice(0, limit).map((item) => {
                    const v = item.entry?.after.version;
                    return (
                      <li key={item.key}>
                        <button
                          aria-pressed={row === item}
                          onClick={() => pick(item.key)}
                        >
                          <strong>
                            {v?.displayId ?? "Project"} ·{" "}
                            {labels[item.event.source]}
                          </strong>
                          <span>
                            {!item.entry && changesByEvent.has(item.event.id)
                              ? item.tags[0] +
                                " " +
                                changesByEvent.get(item.event.id)?.label
                              : item.tags.join(" · ")}
                            {item.event.source === "review" && item.entry
                              ? " · " + w(states[item.entry.after.review])
                              : ""}
                          </span>
                          <small>
                            <When event={item.event} />
                          </small>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {limit < visible.length && (
                  <button onClick={() => setLimit(limit + 40)}>
                    Show earlier changes
                  </button>
                )}
              </section>
              <section
                aria-label="Change details"
                className="history-detail"
                key={row.key}
              >
                <div className="history-meta">
                  {labels[row.event.source]} · {modes[row.event.mode]} ·{" "}
                  <When event={row.event} />
                </div>
                <h2>{version && version.displayId + " · "}What changed?</h2>
                <p role="status">{row.event.reason}</p>
                {criterion && criterion.edit.content.kind === "test" && (
                  <div>
                    <h3>
                      Test case TC-{criterion.edit.uuid.slice(0, 8)} /{" "}
                      {criterion.label}
                    </h3>
                    <p>
                      {criterion.edit.origin} /{" "}
                      {criterion.edit.requirements
                        .map((r) => heads.get(r.uuid)?.version.displayId)
                        .join(", ")}
                    </p>
                    <p>
                      {w("Given")} {criterion.edit.content.given}
                    </p>
                    <p>
                      {w("When")} {criterion.edit.content.when}
                    </p>
                    <p>
                      {w("Then")} {criterion.edit.content.then}
                    </p>
                    <p>
                      {w("Criteria")}{" "}
                      {criterion.edit.content.criteria
                        .map((c) => "AC-" + c.uuid.slice(0, 8))
                        .join(", ")}
                    </p>
                    {row.event.change && "outcome" in row.event.change && (
                      <p>{row.event.change.evidence}</p>
                    )}
                  </div>
                )}
                {criterion && criterion.edit.content.kind === "impact" && (
                  <div>
                    <h3>
                      {w("Proposal")} {criterion.label}
                    </h3>
                    <p>
                      {
                        heads.get(criterion.edit.requirements[0].uuid)?.version
                          .displayId
                      }{" "}
                      / {criterion.edit.content.operation}
                    </p>
                    <p>{criterion.edit.content.proposed}</p>
                    <p>{criterion.edit.content.rationale}</p>
                    <small>
                      {w("Baseline")} {criterion.edit.content.baseline}
                    </small>
                  </div>
                )}
                {criterion &&
                  criterion.edit.content.kind === "relationship" && (
                    <div>
                      <h3>
                        {w("Relationship")} {criterion.label}
                      </h3>
                      <p>
                        {criterion.edit.requirements
                          .map(
                            (r) =>
                              heads.get(r.uuid)?.version.displayId +
                              " (revision " +
                              numbers.get(r.versionId + r.uuid) +
                              ")",
                          )
                          .join(
                            " " +
                              types[
                                criterion.edit.content.relation
                              ].label.toLowerCase() +
                              " ",
                          )}
                      </p>
                      <p>{criterion.edit.content.rationale}</p>
                      <small>
                        {criterion.edit.origin} / {criterion.edit.uuid}
                      </small>
                    </div>
                  )}
                {criterion && criterion.edit.content.kind === "criterion" && (
                  <div>
                    <h3>
                      {w("Criterion")} {criterion.label}
                    </h3>
                    <p>
                      {criterion.edit.uuid} / {criterion.edit.origin}
                    </p>
                    <p>
                      {criterion.edit.requirements
                        .map(
                          (r) =>
                            heads.get(r.uuid)?.version.displayId +
                            " (revision " +
                            numbers.get(r.versionId + r.uuid) +
                            ")",
                        )
                        .join(", ")}
                    </p>
                    <p>
                      {w("Condition:")} {criterion.edit.content.condition}
                    </p>
                    <p>
                      {w("Expected:")} {criterion.edit.content.expected}
                    </p>
                    {criterion.edit.content.threshold && (
                      <p>
                        Target: {criterion.edit.content.threshold}{" "}
                        {criterion.edit.content.units}
                      </p>
                    )}
                    {!!criterion.edit.content.answerIds.length && (
                      <p>
                        Answers: {criterion.edit.content.answerIds.join(", ")}
                      </p>
                    )}
                  </div>
                )}
                {row.event.intake && (
                  <details>
                    <summary>
                      {row.event.intake.method === "guided"
                        ? "Guided discovery"
                        : row.event.intake.method === "document"
                          ? row.event.intake.source.filename
                          : "Direct input"}{" "}
                      · Submitted description
                    </summary>
                    <blockquote style={{ whiteSpace: "pre-wrap" }}>
                      {row.event.intake.description}
                    </blockquote>
                    {row.event.intake.method === "document" && (
                      <>
                        <b>
                          Original extraction{" "}
                          {row.event.intake.source.original ===
                          row.event.intake.description
                            ? "(unchanged)"
                            : "(edited before analysis)"}
                        </b>
                        <blockquote style={{ whiteSpace: "pre-wrap" }}>
                          {row.event.intake.source.original}
                        </blockquote>
                      </>
                    )}
                  </details>
                )}
                {entry && version && current ? (
                  <>
                    <div className="history-tools">
                      <b>
                        Version {number(version, entry.after.versionId)} ·{" "}
                        {w(states[entry.after.review])}
                      </b>
                      {historical && (
                        <button
                          aria-pressed={compare}
                          onClick={() => setCompare(!compare)}
                        >
                          {compare ? "Show this change" : "Compare versions"}{" "}
                          <ArrowRight />
                        </button>
                      )}
                    </div>
                    {compare && historical ? (
                      <Comparison
                        before={entry.after}
                        after={current}
                        left="Selected version"
                        right={active ? "Current version" : "Last version"}
                      />
                    ) : (
                      <Comparison
                        before={entry.before}
                        after={entry.after}
                        right={
                          entry.before
                            ? "After"
                            : row.event.source === "import"
                              ? "Imported version"
                              : "Original version"
                        }
                      />
                    )}
                    <details>
                      <summary>{w("Original source evidence")}</summary>
                      <blockquote>
                        {version.requirement.source_excerpt}
                      </blockquote>
                    </details>
                    {!active ? (
                      <p>
                        This analysis was replaced. Its history is available for
                        reference only.
                      </p>
                    ) : (
                      historical && (
                        <button
                          className="primary"
                          onClick={() => {
                            try {
                              setPreview(
                                restore(
                                  project,
                                  entry.after.versionId,
                                  version.uuid,
                                ),
                              );
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : "Cannot restore this version.",
                              );
                            }
                          }}
                        >
                          <RotateCcw />
                          {w("Restore this version")}
                        </button>
                      )
                    )}
                    {error && <p role="alert">{w(error)}</p>}
                  </>
                ) : (
                  row.event.generalQuestions.map((q) => (
                    <section key={q.id}>
                      <h3>{q.question}</h3>
                      <p>{q.user_answer ?? "Awaiting an answer"}</p>
                    </section>
                  ))
                )}
              </section>
            </div>
          )}
        </>
      )}
      {preview && (
        <dialog
          className="restore-dialog"
          aria-labelledby="restore-heading"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setPreview(undefined)}
        >
          <h2 id="restore-heading">{w("Restore this version?")}</h2>
          <p>
            This adds a new version. Previous changes stay in history. All
            affected requirements below will need review, including any that
            share an answer. Later questions and drafts stay available.
          </p>
          {restoreEntries.map((e) => (
            <section key={e.after.version.uuid}>
              <h3>{e.after.version.displayId}</h3>
              <Comparison
                before={e.before}
                after={e.after}
                left="Current"
                right="After restoring"
              />
            </section>
          ))}
          <div className="history-tools">
            <button autoFocus onClick={() => setPreview(undefined)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                setPreview(undefined);
                filter("");
                setKind("");
                pick();
                setLimit(40);
                apply(project, preview);
              }}
            >
              Confirm restore
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
