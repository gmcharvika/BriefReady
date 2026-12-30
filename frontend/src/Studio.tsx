import { Suggestion } from "./Suggestion";
import { useWords } from "./language";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, ClipboardCheck } from "lucide-react";
import { createEntity, editEntity, reviewEntity } from "./project";
import {
  blankCriterion,
  generate,
  studioData,
  numericTarget,
  unfinished,
  type RecordAC,
} from "./criteria";
import type { Criterion, Project, EntityReview } from "./projectTypes";
import "./studio.css";

type Data = ReturnType<typeof studioData>;
type Draft = {
  old?: RecordAC;
  content: Criterion;
  ids: string[];
  generated: boolean;
};
function Editor({
  draft,
  data,
  commit,
  close,
}: {
  draft: Draft;
  data: Data;
  commit: (d: Draft) => void;
  close: () => void;
}) {
  const w = useWords();
  const dialog = useRef<HTMLDialogElement>(null);
  const [content, set] = useState(draft.content);
  const [ids, link] = useState(draft.ids);
  const [error, fail] = useState("");
  const [discard, ask] = useState(false);
  const [verified, verify] = useState(false);
  const changed = content !== draft.content || ids !== draft.ids;
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);
  const cancel = () => (changed ? ask(true) : close());
  const available = (list: string[]) => [
    ...new Map(
      data.active
        .filter((a) => list.includes(a.uuid))
        .flatMap((a) =>
          a.questions
            .filter((q) => q.status === "answered")
            .map((q) => [q.id, q] as const),
        ),
    ).values(),
  ];
  const choices = [...data.active].sort(
    (a, b) =>
      Number(draft.ids.includes(b.uuid)) - Number(draft.ids.includes(a.uuid)),
  );
  const answers = available(ids);
  const old = draft.old;
  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }
  return (
    <dialog
      data-unsaved={changed}
      ref={dialog}
      className="ac-dialog"
      aria-labelledby="ac-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <h2 id="ac-title">
        {w(
          old
            ? old.stale
              ? "Review stale criterion"
              : "Edit criterion"
            : draft.generated
              ? "Suggested draft"
              : "Custom criterion",
        )}
      </h2>
      {discard ? (
        <>
          <p>Discard your unsaved changes?</p>
          <div className="ac-actions">
            <button onClick={() => ask(false)}>Keep editing</button>
            <button onClick={close}>Discard changes</button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!ids.length) return fail("Choose at least one requirement.");
            if (!content.condition.trim() || !content.expected.trim())
              return fail("Enter a condition and expected result.");
            if (content.units?.trim() && !content.threshold?.trim())
              return fail("Enter a target for these units.");
            try {
              commit({
                ...draft,
                ids,
                content: {
                  ...content,
                  condition: content.condition.trim(),
                  expected: content.expected.trim(),
                  threshold: content.threshold?.trim() || null,
                  units: content.units?.trim() || null,
                },
              });
            } catch (e) {
              fail(
                e instanceof Error ? e.message : "Could not save this draft.",
              );
            }
          }}
        >
          <p>
            {w(
              "Saving creates a pending revision. Replacing approved criteria reopens affected reviews and can make tests stale.",
            )}
          </p>
          {old?.stale && (
            <p className="ac-warn">
              Compare the previous evidence with the latest wording. Choose
              confirmed answers again. Saving will link the draft to current
              revisions.
            </p>
          )}
          {old?.stale && (
            <details>
              <summary>{w("Previous evidence")}</summary>
              {old.requirements.map((r) => {
                const { version: v, number } = data.evidence(r);
                return (
                  <div key={r.uuid}>
                    <p>
                      {v.displayId} / Revision {number} / {v.requirement.text}
                    </p>
                    {v.questions
                      .filter((q) => old.content.answerIds.includes(q.id))
                      .map((q) => (
                        <p key={q.id}>
                          {q.id} / {q.user_answer}
                        </p>
                      ))}
                  </div>
                );
              })}
            </details>
          )}
          {draft.generated && (
            <p>
              Check the quoted result against its source. If a limit is missing,
              ask which value, unit and conditions apply.
            </p>
          )}
          <fieldset>
            <legend>Requirements</legend>
            {choices.map((a) => (
              <label key={a.uuid}>
                <input
                  type="checkbox"
                  checked={ids.includes(a.uuid)}
                  onChange={() => {
                    const next = toggle(ids, a.uuid);
                    link(next);
                    verify(false);
                    set({
                      ...content,
                      answerIds: content.answerIds.filter((id) =>
                        available(next).some((q) => q.id === id),
                      ),
                    });
                  }}
                />
                {a.displayId} · {a.requirement.text}
              </label>
            ))}
          </fieldset>
          {answers.length > 0 && (
            <fieldset>
              <legend>{w("Confirmed answers used as evidence")}</legend>
              {answers.map((q) => (
                <label key={q.id}>
                  <input
                    type="checkbox"
                    checked={content.answerIds.includes(q.id)}
                    onChange={() =>
                      set({
                        ...content,
                        answerIds: toggle(content.answerIds, q.id),
                      })
                    }
                  />
                  {q.id} · {q.user_answer}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            {w("Condition")}
            <textarea
              required
              rows={2}
              maxLength={2000}
              placeholder="When should this rule apply?"
              value={content.condition}
              onChange={(e) => set({ ...content, condition: e.target.value })}
            />
          </label>
          <label>
            {w("Expected result")}
            <textarea
              required
              rows={3}
              maxLength={2000}
              placeholder="What should someone see or measure?"
              value={content.expected}
              onChange={(e) => set({ ...content, expected: e.target.value })}
            />
          </label>
          <div className="ac-actions">
            {(["threshold", "units"] as const).map((k) => (
              <label key={k}>
                {w(k === "threshold" ? "Target or limit" : "Units")} (optional)
                <input
                  maxLength={100}
                  value={content[k] ?? ""}
                  onChange={(e) => set({ ...content, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {unfinished(content) && (
            <p className="ac-warn">
              Incomplete draft. Replace marked parts before approval.
            </p>
          )}
          {old?.stale && (
            <label>
              <input
                type="checkbox"
                required
                checked={verified}
                onChange={(e) => verify(e.target.checked)}
              />
              I checked the latest wording and evidence.
            </label>
          )}
          {error && <p role="alert">{w(error)}</p>}
          <div className="ac-actions">
            <button type="button" onClick={cancel}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!!old && !old.stale && !changed}
            >
              Save draft
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

export function Studio({
  project,
  initialId,
  update,
  go,
}: {
  project: Project;
  initialId: string;
  update: (p: Project) => void;
  go: (i: number, id?: string) => void;
}) {
  const w = useWords();
  const data = useMemo(() => studioData(project), [project]);
  const { active, records, evidence, forRequirement, targeted } = data;
  const [selected, select] = useState(initialId.split("/")[0]);
  const [filter, show] = useState("");
  const [answer, choose] = useState("");
  const [draft, edit] = useState<Draft>();
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const missing = active.filter((a) => !targeted(a.uuid));
  const stale = records.filter((c) => c.stale);
  const options = active.filter(
    (a) =>
      !filter ||
      (filter === "missing"
        ? !targeted(a.uuid)
        : stale.some((c) => c.requirements.some((r) => r.uuid === a.uuid))),
  );
  const current = options.find((a) => a.uuid === selected) ?? options[0];
  const reminder =
    current?.requirement.text ===
    "Participants should receive deadline reminders.";
  const confirmation =
    current?.requirement.text ===
    "Eligible teams receive a registration confirmation.";
  const suggestedAnswer = current?.questions.find(
    (q) =>
      q.status === "answered" &&
      q.question === "When should reminders be sent?",
  );
  const prepared =
    reminder || confirmation
      ? {
          ...blankCriterion(),
          condition: reminder
            ? "A participant is registered and submissions are still open."
            : "An eligible team completes registration.",
          expected: reminder
            ? suggestedAnswer
              ? "Send a deadline reminder. Timing: " +
                suggestedAnswer.user_answer
              : "Send the participant a reminder 30 minutes before submissions close."
            : "The team receives a registration confirmation.",
          answerIds: suggestedAnswer ? [suggestedAnswer.id] : [],
        }
      : null;
  const focusId = initialId.split("/")[1];
  const list = current
    ? forRequirement(current.uuid).sort(
        (a, b) => Number(b.uuid === focusId) - Number(a.uuid === focusId),
      )
    : [];
  function reset(id: string) {
    select(id);
    choose("");
    notify("");
    fail("");
  }
  function save(d: Draft) {
    const requirements = data.active
      .filter((a) => d.ids.includes(a.uuid))
      .map(({ uuid, versionId }) => ({ uuid, versionId }));
    const origin = d.generated ? ("suggestion" as const) : ("user" as const);
    const value = { requirements, content: d.content, origin };
    const next = d.old
      ? editEntity(
          project,
          { ...value, uuid: d.old.uuid, previous: d.old.versionId },
          "Updated criterion and current evidence.",
        )
      : createEntity(
          project,
          value,
          d.generated
            ? "Saved a suggested criterion draft."
            : "Created a custom criterion.",
        );
    update(next);
    edit(undefined);
    show("");
    reset(d.ids.includes(current.uuid) ? current.uuid : d.ids[0]);
    notify("Draft saved in this project. Review it before approval.");
  }
  function review(c: RecordAC, state: EntityReview["state"]) {
    try {
      const next = reviewEntity(
        project,
        { uuid: c.uuid, versionId: c.versionId, state },
        "Criterion marked " + state + ".",
      );
      update(next);
      fail("");
      show("");
      select(current.uuid);
      notify(
        "Criterion " + state + ". Check affected reviews in Project history.",
      );
    } catch (e) {
      fail(e instanceof Error ? e.message : "Review failed.");
    }
  }
  return (
    <div className="studio">
      <h1>{w("Acceptance criteria")}</h1>
      <p>
        {w(
          "A criterion says when a requirement applies and what you should observe. Use a target when a number matters. Approval defines what to check. Test results are recorded separately.",
        )}
      </p>
      {!active.length ? (
        <div className="ac-card">
          <h2>{w("No requirements yet")}</h2>
          <p>
            Start with a project description or an editable sample. You can then
            define what a successful result looks like.
          </p>
          <button onClick={() => go(0)}>{w("Go to workspace")}</button>
        </div>
      ) : (
        <>
          <div className="ac-actions ac-filters">
            <button
              aria-pressed={!filter}
              onClick={() => {
                show("");
                reset("");
              }}
            >
              {w("All requirements")} · {active.length}
            </button>
            <button
              aria-pressed={filter === "missing"}
              onClick={() => {
                show("missing");
                reset("");
              }}
            >
              {w("Without approved numeric targets ·")} {missing.length}
            </button>
            <button
              aria-pressed={filter === "stale"}
              onClick={() => {
                show("stale");
                reset("");
              }}
            >
              {w("Stale criteria ·")} {stale.length}
            </button>
          </div>
          <p>
            {w(
              "Numeric checks look for an explicit target or a number with a recognized unit. Observable outcomes may need no number.",
            )}
          </p>
          {!current ? (
            <p role="status">No requirements match this filter.</p>
          ) : (
            <>
              <label>
                {w("Requirement")}
                <select
                  value={current.uuid}
                  onChange={(e) => {
                    reset(e.target.value);
                    history.replaceState(
                      { ...history.state, target: e.target.value },
                      "",
                    );
                  }}
                >
                  {options.map((a) => (
                    <option key={a.uuid} value={a.uuid}>
                      {a.displayId} · {a.requirement.text.slice(0, 90)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="columns">
                <div>
                  <div className="ac-source">
                    <small>
                      {current.displayId} · Revision {evidence(current).number}
                    </small>
                    <h3>{current.requirement.text}</h3>
                    <p>
                      Source ·{" "}
                      {current.requirement.source_excerpt ||
                        "No excerpt recorded"}
                    </p>
                    {current.questions.filter((q) => q.status === "answered")
                      .length > 0 && (
                      <label>
                        {w("Draft from")}
                        <select
                          value={answer}
                          onChange={(e) => choose(e.target.value)}
                        >
                          <option value="">{w("Requirement wording")}</option>
                          {current.questions
                            .filter((q) => q.status === "answered")
                            .map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.id} · {q.user_answer}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {answer && (
                      <p>
                        Confirmed ·{" "}
                        {
                          current.questions.find((q) => q.id === answer)
                            ?.user_answer
                        }
                      </p>
                    )}
                    {prepared && (
                      <Suggestion
                        key={current.uuid}
                        use={() =>
                          edit({
                            ids: [current.uuid],
                            content: prepared,
                            generated: true,
                          })
                        }
                      >
                        <p>
                          {prepared.condition} {prepared.expected}
                        </p>
                      </Suggestion>
                    )}
                    <div className="ac-actions">
                      <button
                        data-walk="criterion"
                        className="primary"
                        onClick={() =>
                          edit({
                            ids: [current.uuid],
                            content: generate(current, answer),
                            generated: true,
                          })
                        }
                      >
                        <ClipboardCheck />
                        {w("Generate draft")}
                      </button>
                      <button
                        onClick={() =>
                          edit({
                            ids: [current.uuid],
                            content: blankCriterion(),
                            generated: false,
                          })
                        }
                      >
                        <Plus />
                        {w("Custom criterion")}
                      </button>
                    </div>
                  </div>
                  <p role="status">{message}</p>
                  {error && <p role="alert">{w(error)}</p>}
                  {!list.length && (
                    <p>
                      {w(
                        "No criteria linked yet. Start with the wording above or write your own.",
                      )}
                    </p>
                  )}
                  {list.map((c) => (
                    <section className="ac-card" key={c.uuid}>
                      <div className="ac-actions">
                        <b
                          className={
                            "ac-state " + (c.stale ? "stale" : c.review)
                          }
                        >
                          {c.stale
                            ? "Stale · previously " + c.review
                            : c.review === "pending"
                              ? "Pending review"
                              : w(c.review)}
                        </b>
                        <small>
                          {c.origin === "suggestion"
                            ? "Suggested"
                            : c.origin === "user"
                              ? "User authored"
                              : "Imported"}{" "}
                          {c.origin === "user" &&
                          data.lineage.get(c.uuid)?.origin === "suggestion"
                            ? " from suggestion"
                            : ""}{" "}
                          · Revision {data.lineage.get(c.uuid)?.revision} ·{" "}
                          {c.uuid.slice(0, 8)}
                        </small>
                      </div>
                      <h3>{c.content.expected}</h3>
                      <p>
                        {w("Condition ·")} {c.content.condition}
                      </p>
                      {c.content.threshold && (
                        <p>
                          {w("Target ·")} {c.content.threshold}{" "}
                          {c.content.units}
                        </p>
                      )}
                      {unfinished(c.content) ? (
                        <p className="ac-warn">
                          Incomplete. Clarify the marked wording before
                          approval.
                        </p>
                      ) : (
                        !numericTarget(c.content) && (
                          <p>
                            {w(
                              "No numeric target detected. Is the outcome directly observable?",
                            )}
                          </p>
                        )
                      )}
                      {c.requirements.map((ref) => {
                        const { version: v, number } = evidence(ref);
                        return (
                          <details key={v.uuid} open={c.stale}>
                            <summary>
                              {v.displayId} · Revision {number} evidence
                            </summary>
                            <p>{v.requirement.text}</p>
                            <p>
                              Source ·{" "}
                              {v.requirement.source_excerpt || "No excerpt"}
                            </p>
                            {v.questions
                              .filter((q) => c.content.answerIds.includes(q.id))
                              .map((q) => (
                                <p key={q.id}>
                                  Confirmed · {q.id} · {q.user_answer}
                                </p>
                              ))}
                          </details>
                        );
                      })}
                      {c.stale && (
                        <p className="ac-warn">
                          A linked requirement changed. This version is excluded
                          from coverage and exports.
                        </p>
                      )}
                      <div className="ac-actions">
                        <button
                          onClick={() =>
                            edit({
                              old: c,
                              content: {
                                ...c.content,
                                answerIds: c.stale ? [] : c.content.answerIds,
                              },
                              generated: false,
                              ids: c.requirements.map((r) => r.uuid),
                            })
                          }
                        >
                          {c.stale ? w("Review stale criterion") : "Edit"}
                        </button>
                        {!c.stale && (
                          <>
                            {c.review === "pending" && (
                              <button onClick={() => review(c, "reviewed")}>
                                {w("Mark reviewed")}
                              </button>
                            )}
                            {c.review !== "rejected" && (
                              <button onClick={() => review(c, "rejected")}>
                                Reject
                              </button>
                            )}
                            {c.review !== "approved" &&
                              c.review !== "rejected" && (
                                <button
                                  className="primary"
                                  disabled={unfinished(c.content)}
                                  onClick={() => review(c, "approved")}
                                >
                                  {w("Approve criterion")}
                                </button>
                              )}
                            {c.review === "rejected" && (
                              <button onClick={() => review(c, "pending")}>
                                Reopen
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </section>
                  ))}
                </div>
                <aside className="panel">
                  <h3>{w("Review checklist")}</h3>
                  <p>
                    Can someone repeat the condition and check the result? Ask
                    for missing values instead of guessing.
                  </p>
                  <p>
                    Approving or withdrawing a criterion reopens affected
                    requirement reviews. Save the project to keep your
                    decisions.
                  </p>
                  <button onClick={() => go(11, current.uuid)}>
                    {w("Test cases")}
                  </button>
                  <button onClick={() => go(2)}>{w("Clarifications")}</button>
                  <button onClick={() => go(5)}>{w("Project history")}</button>
                </aside>
              </div>
            </>
          )}
        </>
      )}
      {draft && (
        <Editor
          draft={draft}
          data={data}
          commit={save}
          close={() => edit(undefined)}
        />
      )}
    </div>
  );
}
