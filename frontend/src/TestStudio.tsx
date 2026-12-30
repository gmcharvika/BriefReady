import { Suggestion } from "./Suggestion";
import { useWords } from "./language";
import { useState, useEffect, useMemo, useRef } from "react";
import type { Project, TestCase } from "./projectTypes";
import { reviewEntity } from "./project";
import {
  caseData,
  type Case,
  type CaseData,
  fields,
  state,
  caseId,
  acId,
  suggestCase,
  describeAC,
  saveCase,
  exportCases,
} from "./cases";
import "./testStudio.css";

type Props = {
  project: Project;
  initial: string;
  go: (i: number, id?: string) => void;
  update: (p: Project) => void;
};
type Steps = Pick<TestCase, "given" | "when" | "then">;
type Draft = {
  old?: Case;
  root: string;
  criterion?: string;
  steps: Steps;
  suggested?: string;
};
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
function Editor({
  data,
  draft,
  project,
  finish,
  close,
}: {
  data: CaseData;
  draft: Draft;
  project: Project;
  finish: (p: Project) => void;
  close: () => void;
}) {
  const w = useWords();
  const { old } = draft;
  const dialog = useRef<HTMLDialogElement>(null);
  const [steps, set] = useState(draft.steps);
  const [ids, link] = useState(
    old?.requirements.map((r) => r.uuid) ?? [draft.root],
  );
  const [criteria, choose] = useState(
    old?.content.criteria
      .map((c) => c.uuid)
      .filter((id) => data.available.some((c) => c.uuid === id)) ??
      (draft.criterion ? [draft.criterion] : []),
  );
  const [error, fail] = useState("");
  const [dirty, change] = useState(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function cancel() {
    if (!dirty || window.confirm("Discard unsaved test edits?")) close();
  }
  function save() {
    try {
      finish(
        saveCase(
          project,
          old,
          steps,
          data.active.filter((r) => ids.includes(r.uuid)),
          data.available.filter((c) => criteria.includes(c.uuid)),
          !!draft.suggested,
        ),
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <dialog
      data-unsaved={dirty}
      ref={dialog}
      className="ac-dialog tc-editor"
      aria-labelledby="case-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <h2 id="case-title">
        {old
          ? "Revise " + caseId(old)
          : draft.suggested
            ? draft.suggested + " suggestion"
            : "Custom test"}
      </h2>
      <p>
        {draft.suggested
          ? "Suggested steps only. Check the wording against the source before saving. "
          : ""}
        {w("Saving creates a pending revision. It does not run a test.")}
      </p>
      {old?.stale && (
        <p className="ac-warn">
          Review the current sources below. Saving replaces the previous links
          with these revisions. Unavailable criteria have been deselected.
        </p>
      )}
      <fieldset>
        <legend>Requirements</legend>
        {data.active.map((r) => (
          <label key={r.uuid}>
            <input
              type="checkbox"
              checked={ids.includes(r.uuid)}
              onChange={() => {
                link(toggle(ids, r.uuid));
                change(true);
              }}
            />
            {r.displayId} · {r.requirement.text}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>{w("Acceptance criteria")}</legend>
        {data.available
          .filter(
            (c) =>
              criteria.includes(c.uuid) ||
              c.requirements.some((r) => ids.includes(r.uuid)),
          )
          .map((c) => (
            <label key={c.uuid}>
              <input
                type="checkbox"
                checked={criteria.includes(c.uuid)}
                onChange={() => {
                  choose(toggle(criteria, c.uuid));
                  change(true);
                }}
              />
              {acId(c)} · {w(c.review)} ·{" "}
              {c.requirements
                .map((r) => data.evidence(r).version.displayId)
                .join(", ")}{" "}
              · {describeAC(c.content)}
            </label>
          ))}
        {!data.available.some((c) =>
          c.requirements.some((r) => ids.includes(r.uuid)),
        ) && (
          <p>
            {w("Add a current criterion for the selected requirement first.")}
          </p>
        )}
      </fieldset>
      {fields.map((k, i) => (
        <label key={k}>
          {w(["Given", "When", "Then"][i])}
          <textarea
            rows={3}
            maxLength={2000}
            placeholder={w(
              ["Starting situation", "Action to perform", "Expected result"][i],
            )}
            value={steps[k]}
            onChange={(e) => {
              set({ ...steps, [k]: e.target.value });
              change(true);
            }}
          />
        </label>
      ))}
      {error && <p role="alert">{w(error)}</p>}
      <div className="ac-actions">
        <button onClick={save}>{w("Save test draft")}</button>
        <button onClick={cancel}>Cancel</button>
      </div>
    </dialog>
  );
}

export function TestStudio({ project, initial, go, update }: Props) {
  const w = useWords();
  const data = useMemo(() => caseData(project), [project]);
  const { active, tests, rows } = data;
  const [scope, filter] = useState(
    active.some((r) => r.uuid === initial) ? initial : "",
  );
  const [selection, pick] = useState(initial);
  const [query, search] = useState("");
  const [status, show] = useState("");
  const [source, choose] = useState("");
  const [draft, edit] = useState<Draft>();
  const [error, fail] = useState(""),
    [message, tell] = useState("");
  const panel = useRef<HTMLElement>(null);
  const options = data.available.flatMap((c) =>
    c.requirements
      .filter((r) => !scope || r.uuid === scope)
      .map((r) => ({
        c,
        r,
        key: r.uuid + c.uuid,
        version: data.evidence(r).version,
      })),
  );
  const selected = options.find((o) => o.key === source) ?? options[0];
  const suggestion =
    selected &&
    suggestCase(selected.c.content, selected.version.requirement.text);
  const negative =
    selected?.c.content.condition === "A team of five students registers.";
  const steps = negative
    ? {
        given: "A team contains five members.",
        when: "They submit their registration.",
        then: "The system rejects the registration and displays the four-member team size limit.",
      }
    : suggestion?.steps;
  const visible = tests.filter(
    (t) =>
      (!scope || t.requirements.some((r) => r.uuid === scope)) &&
      (!status ||
        state(t) === status ||
        (status === "suggestion" &&
          data.origins.get(t.uuid) === "suggestion")) &&
      [
        caseId(t),
        ...fields.map((k) => t.content[k]),
        ...t.requirements.map((r) => data.evidence(r).version.displayId),
        ...t.content.criteria.map(acId),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = visible.find((t) => t.uuid === selection) ?? visible[0];
  const canApprove = current?.content.criteria.every((ref) =>
    data.available.some(
      (c) =>
        c.uuid === ref.uuid &&
        c.versionId === ref.versionId &&
        c.review === "approved",
    ),
  );
  function commit(next: Project, msg: string) {
    update(next);
    edit(undefined);
    pick(next.history.at(-1)?.change?.uuid ?? "");
    show("");
    search("");
    filter("");
    fail("");
    tell(msg);
  }
  function review(t: Case, decision: "approved" | "rejected") {
    try {
      commit(
        reviewEntity(
          project,
          { uuid: t.uuid, versionId: t.versionId, state: decision },
          "Test design " + decision + " after human review.",
        ),
        "Test " + decision + ". Execution unchanged.",
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function download(format: "md" | "csv") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([exportCases(data, visible, format)], {
        type:
          format === "csv"
            ? "text/csv;charset=utf-8"
            : "text/markdown;charset=utf-8",
      }),
    );
    a.download = "test-cases." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  if (!active.length)
    return (
      <section>
        <h2>{w("Test Case Studio")}</h2>
        <p>
          {w(
            "Analyze a brief and add acceptance criteria to start designing tests.",
          )}
        </p>
        <button onClick={() => go(0)}>{w("Go to workspace")}</button>
      </section>
    );
  const root = scope || selected?.r.uuid || active[0].uuid;
  return (
    <section className="studio tc">
      <h2>{w("Test Case Studio")}</h2>
      <p>
        {w(
          "Describe the starting situation (Given), action (When) and expected result (Then). Approval reviews the design. Execution is separate.",
        )}
      </p>
      <div className="tc-counts">
        {[
          [tests.length, "Total tests"],
          [tests.filter((t) => state(t) === "approved").length, "Approved"],
          [tests.filter((t) => t.stale).length, "Stale"],
          [
            rows.filter((r) => r.covered).length + " / " + rows.length,
            "Requirements covered",
          ],
        ].map(([value, label]) => (
          <div key={String(label)}>
            <strong>{value}</strong>
            {w(String(label))}
          </div>
        ))}
      </div>
      <p>
        {w(
          "Project coverage counts requirements with at least one approved criterion and a current approved test for every approved criterion.",
        )}
      </p>
      <div data-walk="test" className="ac-source">
        <label>
          {w("Scenario source")}
          <select
            value={selected?.key ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!selected && <option>{w("No current criteria")}</option>}
            {options.map((o) => (
              <option key={o.key} value={o.key}>
                {o.version.displayId} · {acId(o.c)} · {w(o.c.review)} ·{" "}
                {describeAC(o.c.content)}
              </option>
            ))}
          </select>
        </label>
        {selected && <p>{describeAC(selected.c.content)}</p>}
        {steps && selected && (
          <Suggestion
            key={selected.key}
            label={negative ? "Prepared example" : "Rule-based"}
            use={() =>
              edit({
                steps,
                suggested: negative ? "Negative" : suggestion?.label,
                root,
                criterion: selected.c.uuid,
              })
            }
          >
            <p>
              Given {steps.given}
              <br />
              When {steps.when}
              <br />
              Then {steps.then}
            </p>
          </Suggestion>
        )}
        {!suggestion && (
          <p>
            Complete the criterion or shorten its wording to generate a
            suggestion.
          </p>
        )}
        <div className="ac-actions">
          <button
            disabled={!suggestion}
            onClick={() =>
              suggestion &&
              edit({
                steps: suggestion.steps,
                suggested: suggestion.label,
                root,
                criterion: selected.c.uuid,
              })
            }
          >
            Suggest{" "}
            {suggestion?.label === "Positive"
              ? "positive test"
              : suggestion?.label === "Negative"
                ? "negative test"
                : suggestion
                  ? "edge case"
                  : "scenario"}
          </button>
          <button
            disabled={!data.available.length}
            onClick={() =>
              edit({ root, steps: { given: "", when: "", then: "" } })
            }
          >
            {w("Custom test")}
          </button>
          <button onClick={() => go(8, root)}>{w("Open criteria")}</button>
        </div>
      </div>
      <div className="map-tools">
        <label>
          {w("Search tests")}
          <input
            type="search"
            value={query}
            placeholder="ID or step"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          {w("Requirement")}
          <select value={scope} onChange={(e) => filter(e.target.value)}>
            <option value="">{w("All requirements")}</option>
            {active.map((r) => (
              <option key={r.uuid} value={r.uuid}>
                {r.displayId} ·{" "}
                {rows.find((x) => x.uuid === r.uuid)?.covered
                  ? "Covered"
                  : "Needs coverage"}{" "}
                · {r.requirement.text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Test status
          <select value={status} onChange={(e) => show(e.target.value)}>
            <option value="">All tests</option>
            {[
              "pending",
              "reviewed",
              "approved",
              "rejected",
              "stale",
              "suggestion",
            ].map((v) => (
              <option key={v} value={v}>
                {w(v === "suggestion" ? "Suggested origin" : v)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="map-buttons">
        <strong aria-live="polite">{visible.length} matching tests</strong>
        <button disabled={!visible.length} onClick={() => download("csv")}>
          Export CSV
        </button>
        <button disabled={!visible.length} onClick={() => download("md")}>
          Export Markdown
        </button>
      </div>
      <div role="status">{message}</div>
      {error && <p role="alert">{w(error)}</p>}
      {!current ? (
        <p>
          {tests.length
            ? "No tests match these filters."
            : "No tests yet. Start with a criterion above."}
        </p>
      ) : (
        <div className="tc-grid">
          <div className="tc-list">
            {visible.map((t) => (
              <button
                key={t.uuid}
                aria-pressed={t === current}
                onClick={() => {
                  pick(t.uuid);
                  tell("");
                  fail("");
                  panel.current?.focus();
                }}
              >
                <b>{caseId(t)}</b>{" "}
                <span className={"ac-state " + state(t)}>{state(t)}</span>
                <small>
                  {t.requirements
                    .map((r) => data.evidence(r).version.displayId)
                    .join(", ")}{" "}
                  · {data.origins.get(t.uuid)}
                </small>
                <span>{t.content.when}</span>
              </button>
            ))}
          </div>
          <article
            ref={panel}
            tabIndex={-1}
            aria-label="Test details"
            className="ac-card"
          >
            <h3>
              {caseId(current)} · v{data.revisions.get(current.uuid)}
            </h3>
            <strong>
              {data.origins.get(current.uuid) === "suggestion"
                ? "Suggested scenario"
                : data.origins.get(current.uuid) === "import"
                  ? "Imported scenario"
                  : "Custom scenario"}{" "}
              · {state(current)}
            </strong>
            {data.origins.get(current.uuid) !== current.origin && (
              <p>
                Originally{" "}
                {data.origins.get(current.uuid) === "suggestion"
                  ? "suggested"
                  : "imported"}
                , now edited by a user.
              </p>
            )}
            <p>
              {w("Execution on this revision ·")}{" "}
              {current.result?.outcome ?? "Not recorded"}
            </p>
            {current.result && <p>{current.result.evidence}</p>}
            {current.stale && (
              <p className="ac-warn">
                Earlier review · {current.review}. Dependencies changed. Recheck
                these steps against current criteria.
              </p>
            )}
            <dl>
              {fields.map((k) => (
                <div key={k}>
                  <dt>{w(k)}</dt>
                  <dd>{current.content[k]}</dd>
                </div>
              ))}
            </dl>
            <h3>{w("Linked evidence")}</h3>
            {current.content.criteria.map((c) => (
              <p key={c.uuid}>
                {acId(c)} · {describeAC(data.history.get(c.versionId)!)}
              </p>
            ))}
            {current.requirements.map((r) => {
              const { version, number } = data.evidence(r);
              return (
                <div key={r.uuid}>
                  <p>
                    {version.displayId} · v{number} · {version.requirement.text}
                  </p>
                  <div className="map-buttons">
                    <button onClick={() => go(1, version.requirement.id)}>
                      View {version.displayId}
                    </button>
                    <button onClick={() => go(8, r.uuid)}>
                      Criteria for {version.displayId}
                    </button>
                  </div>
                </div>
              );
            })}
            {!canApprove && (
              <p>
                Approve the current linked criteria before approving this test.
              </p>
            )}
            <div className="ac-actions">
              <button
                onClick={() =>
                  edit({ root, old: current, steps: current.content })
                }
              >
                {current.stale ? "Review stale test" : "Edit test"}
              </button>
              {!current.stale && current.review !== "rejected" && (
                <>
                  {current.review !== "approved" && (
                    <button
                      disabled={!canApprove}
                      onClick={() => review(current, "approved")}
                    >
                      {w("Approve test")}
                    </button>
                  )}
                  <button onClick={() => review(current, "rejected")}>
                    {w("Reject test")}
                  </button>
                </>
              )}
            </div>
          </article>
        </div>
      )}
      {draft && (
        <Editor
          data={data}
          project={project}
          draft={draft}
          close={() => edit(undefined)}
          finish={(p) => commit(p, "Test draft saved. Review required.")}
        />
      )}
    </section>
  );
}
