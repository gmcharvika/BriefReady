import { useWords } from "./language";
import { useMemo, useState } from "react";
import type { Project } from "./projectTypes";
import {
  guidance,
  priorities,
  incomplete,
  notificationQuestion,
} from "./guidance";
import "./questions.css";

function RelatedEvidence({
  children,
  count,
}: {
  children: React.ReactNode;
  count: number;
}) {
  if (count <= 2) return <>{children}</>;
  return (
    <details>
      <summary>Review related requirements ({count})</summary>
      {children}
    </details>
  );
}

const constraintTerms = [
  [/\bsecurity\b/i, "Security", "Who can see or change information?"],
  [/\bperformance\b/i, "Performance", "How quickly should an action finish?"],
  [/\bavailability\b/i, "Availability", "When must the service be working?"],
  [
    /\bregulatory\b/i,
    "Regulatory constraints",
    "What official rules apply, if any?",
  ],
] as const;

function ConstraintHelp({
  question,
  bakery,
}: {
  question: string;
  bakery: boolean;
}) {
  const terms = constraintTerms.filter(([match]) => match.test(question));
  if (!terms.length) return null;
  return (
    <div className="plain-help">
      {terms.map(([, term, meaning]) => (
        <div key={term}>
          <strong>{term}</strong> &mdash; {meaning}
        </div>
      ))}
      {bakery && /\bsecurity\b/i.test(question) && (
        <p>Example only: Who should be able to read a customer's cake order?</p>
      )}
    </div>
  );
}

export function Questions({
  guided,
  initialTarget,
  project,
  inspect,
  set,
  save,
  regenerate,
}: {
  guided: boolean;
  initialTarget: string;
  project: Project;
  inspect: (uuid: string, cockpit: boolean) => void;
  set: (v: Record<string, string | null>) => void;
  save: () => void;
  regenerate?: () => void;
}) {
  const w = useWords();
  const { notes } = project;
  const b = project.brief!;
  const [priority, prioritize] = useState("");
  const [status, filter] = useState(initialTarget === "open" ? "open" : "");
  const [target, focus] = useState(
    initialTarget === "open" ? "" : initialTarget.split("/")[0],
  );
  // Typing edits notes only. Rebuild when confirmed content or evidence changes.
  const items = useMemo(
    () => guidance(project),
    [
      project.projectId,
      project.brief,
      project.history,
      project.headRevisionId,
      project.resolvedGaps,
      project.dismissals,
    ],
  );
  const open = items.filter(({ q }) => q.status === "open").length;
  const preferred = initialTarget.split("/")[1];
  const visible = items
    .filter(
      ({ q, priority: level, related }) =>
        (!target || related.some((x) => x.subject.uuid === target)) &&
        (!priority || priority === level) &&
        (!status ||
          status === q.status ||
          (status === "later" && notes[q.id] === null && q.status === "open") ||
          (status === "draft" && !!notes[q.id]?.trim())),
    )
    .sort(
      (a, b) => Number(b.q.id === preferred) - Number(a.q.id === preferred),
    );
  const drafts = Object.keys(notes).filter((id) => notes[id]?.trim());
  const count = drafts.length;
  const hidden = drafts.some((id) => !visible.some(({ q }) => q.id === id));
  const unfinished = drafts.some((id) => incomplete(notes[id]));
  const blocked =
    !count ||
    hidden ||
    unfinished ||
    count > 50 ||
    count + b.confirmed_answers.length > 100;
  const reset = () => {
    focus("");
    prioritize("");
    filter("");
  };
  const draft = (id: string, value: string | null) =>
    set({ ...notes, [id]: value });

  return (
    <>
      <div className="clarify">
        <h1>{w("Clarifications")}</h1>
        <div className="actions">
          <p>
            {open} open · {items.length - open} answered
          </p>
        </div>
        {target && (
          <p>
            Linked to{" "}
            {project.identities.find((i) => i.uuid === target)?.displayId}.{" "}
            <button onClick={() => focus("")}>Show all requirements</button>
          </p>
        )}
        {!!items.length && (
          <>
            <div className="clarify-tools">
              <label>
                {w("Priority")}
                <select
                  value={priority}
                  onChange={(e) => prioritize(e.target.value)}
                >
                  <option value="">{w("All priorities")}</option>
                  {priorities.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                {w("Answer status")}
                <select value={status} onChange={(e) => filter(e.target.value)}>
                  <option value="">All questions</option>
                  <option value="open">{w("Open")}</option>
                  <option value="answered">Answered</option>
                  <option value="draft">{w("With drafts")}</option>
                  <option value="later">{w("Decide later")}</option>
                </select>
              </label>
              <button onClick={reset}>Clear filters</button>
              <span role="status">
                Showing {visible.length} of {items.length}
              </span>
            </div>
            <details>
              <summary>How priority works</summary>
              <p>
                High means a severe gap, a possible conflict or at least two
                more requirements reached through approved links. Medium means a
                medium gap, a shared decision, one further link or an active
                quality suggestion beyond missing criteria. Otherwise priority
                is low.
              </p>
              <p>
                These are local review hints based on the current brief,
                including for answered questions. Drafts and deferred questions
                do not change confirmed decisions.
              </p>
            </details>
          </>
        )}
        <div className="columns">
          <div>
            {!b.clarification_questions.length && (
              <p>{w("No questions returned for this analysis.")}</p>
            )}
            {!!items.length && !visible.length && (
              <p>No questions match these filters.</p>
            )}
            {visible.map(
              ({
                q,
                priority: level,
                why,
                impact,
                related,
                downstream,
                suggestion,
              }) => (
                <section
                  data-walk="question"
                  className="question"
                  key={q.id}
                  aria-label={q.id}
                >
                  <div className="question-meta">
                    <b data-priority={level}>{level}</b>
                    <small>
                      {q.id} / {w(q.status)}
                      {notes[q.id] === null && !q.user_answer
                        ? " / Decide later"
                        : notes[q.id]?.trim()
                          ? " / Draft"
                          : ""}
                    </small>
                  </div>
                  <h3>{q.question}</h3>
                  <p>{q.reason || impact}</p>
                  {guided && q.reason?.includes("NFR") && (
                    <p className="plain-help">
                      NFR means non-functional requirement, a quality or limit
                      the system must meet.
                    </p>
                  )}
                  {guided && (
                    <ConstraintHelp
                      question={q.question}
                      bakery={
                        /\bbakery\b/i.test(b.original_description) &&
                        /\bcakes?\b/i.test(b.original_description)
                      }
                    />
                  )}
                  <p className="why">
                    <strong>Why {level.toLowerCase()}?</strong> {why}
                  </p>
                  <RelatedEvidence count={related.length}>
                    {related.map((x) => (
                      <blockquote key={x.subject.uuid}>
                        {x.r.text}
                        {x.displayId !== x.r.id && (
                          <p>Source ID {x.r.id} in this analysis</p>
                        )}
                        <div className="question-links">
                          <button
                            onClick={() => inspect(x.subject.uuid, false)}
                          >
                            View {x.displayId}
                          </button>
                          <button onClick={() => inspect(x.subject.uuid, true)}>
                            {w("Quality for")} {x.displayId} (
                            {x.findings.filter((f) => !f.dismissed).length}{" "}
                            active)
                          </button>
                        </div>
                      </blockquote>
                    ))}
                  </RelatedEvidence>
                  {!!downstream.length && (
                    <details>
                      <summary>
                        Other affected requirements ({downstream.length})
                      </summary>
                      {downstream.map((x) => (
                        <div className="question-links" key={x.subject.uuid}>
                          <button
                            onClick={() => inspect(x.subject.uuid, false)}
                          >
                            View {x.displayId}
                          </button>
                          <button onClick={() => inspect(x.subject.uuid, true)}>
                            {w("Quality for")} {x.displayId}
                          </button>
                        </div>
                      ))}
                    </details>
                  )}
                  {q.user_answer ? (
                    <>
                      <p>
                        <b>{w("Saved answer")}</b> · {q.user_answer}
                      </p>
                      <details>
                        <summary>{w("Answer history")}</summary>
                        {b.confirmed_answers
                          .filter((a) => a.question_id === q.id)
                          .map((a, i) => (
                            <p key={i}>
                              Answer {i + 1} · {a.answer}
                            </p>
                          ))}
                      </details>
                    </>
                  ) : null}
                  {q.user_answer && notes[q.id] == null ? (
                    <button onClick={() => set({ ...notes, [q.id]: "" })}>
                      {w("Revise answer")}
                    </button>
                  ) : notes[q.id] === null ? (
                    <button onClick={() => set({ ...notes, [q.id]: "" })}>
                      Answer now
                    </button>
                  ) : (
                    <>
                      <div className="answer-idea">
                        <strong>{w("Suggested starting point")}</strong>
                        {guided && (
                          <p className="plain-help">
                            Check this suggestion against your needs. Edit it
                            before submitting if anything is missing or wrong.
                          </p>
                        )}
                        {notificationQuestion(q.question) && (
                          <p>
                            Example options only: SMS, email or WhatsApp. Choose
                            the method you actually want.
                          </p>
                        )}
                        <p>{suggestion}</p>
                        <button
                          disabled={!!notes[q.id]?.trim()}
                          onClick={() => draft(q.id, suggestion)}
                        >
                          {w("Use suggestion")}
                        </button>
                      </div>
                      <label>
                        {q.user_answer ? w("Revise answer") : "Your answer"}
                        <textarea
                          data-walk="answer"
                          aria-label={
                            (q.user_answer
                              ? w("Revise answer") + " "
                              : "Your answer ") + q.id
                          }
                          maxLength={2000}
                          rows={3}
                          placeholder={
                            q.user_answer ||
                            w("Add measurable criteria or context…")
                          }
                          value={notes[q.id] ?? ""}
                          onChange={(e) =>
                            set({ ...notes, [q.id]: e.target.value })
                          }
                        />
                      </label>
                      {incomplete(notes[q.id]) && (
                        <p role="status">
                          Replace every marked part, including the brackets, or
                          write your own answer.
                        </p>
                      )}
                      {notes[q.id] && (
                        <button onClick={() => draft(q.id, "")}>
                          Clear draft
                        </button>
                      )}
                      <button
                        disabled={!!notes[q.id]?.trim()}
                        onClick={() => draft(q.id, null)}
                      >
                        {q.user_answer
                          ? "Keep previous answer"
                          : "Decide later"}
                      </button>
                    </>
                  )}
                  {!!notes[q.id]?.trim() && !blocked && (
                    <button
                      type="button"
                      className="jump-submit"
                      onClick={() => {
                        const button =
                          document.querySelector<HTMLButtonElement>(
                            '[data-walk="submit"]',
                          );
                        button?.focus({ preventScroll: true });
                        button?.scrollIntoView({ block: "center" });
                      }}
                    >
                      Go to submission ({count})
                    </button>
                  )}
                </section>
              ),
            )}
          </div>
          <aside className="panel">
            <h3>{w("Update the brief")}</h3>
            <p>
              {guided
                ? "Type your answer or edit the example. Submit to include it in the document. Clear the draft to leave a question for later."
                : "Type your own answer or edit a suggestion. Clear a draft before choosing Decide later. Deferred questions stay open. Only submitted answers enter the brief."}
            </p>
            {b.mode === "live_gemini" && (
              <p>
                Submitting records your answers without rewriting requirements
                or closing gaps. Save the project to keep your changes.
              </p>
            )}
            <button
              className="primary"
              disabled={blocked}
              data-walk="submit"
              onClick={save}
            >
              Submit answers ({count})
            </button>
            {regenerate && (
              <button disabled={blocked} onClick={regenerate}>
                Submit and request AI revision
              </button>
            )}
            {hidden && (
              <p>
                Some drafts are hidden. Clear filters to review them before
                submitting.
              </p>
            )}
            {unfinished && (
              <p>Complete or clear suggested drafts before submitting.</p>
            )}
            {count > 50 && <p>Submit up to 50 answers per round.</p>}
            {count + b.confirmed_answers.length > 100 && (
              <p>History is limited to 100 answers.</p>
            )}
            {b.gaps.length > 0 && <h3>{w("Open gaps")}</h3>}
            {b.gaps.map((g) => (
              <p key={g.id}>
                <b>{g.id}</b> · {g.description}
              </p>
            ))}
          </aside>
        </div>
      </div>
    </>
  );
}
