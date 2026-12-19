import type { Brief } from "./api";

export function Questions({
  displayIds,
  brief: b,
  notes,
  set,
  save,
}: {
  displayIds: Map<string, string>;
  brief: Brief;
  notes: Record<string, string | null>;
  set: (v: Record<string, string | null>) => void;
  save: () => void;
}) {
  const count = Object.values(notes).filter((v) => v?.trim()).length;
  return (
    <>
      <h1>Clarifications</h1>
      <div className="actions">
        <p>
          {b.unresolved_questions_count} open ·{" "}
          {b.summary.answered_questions_count} answered
        </p>
      </div>
      <div className="columns">
        <div>
          {!b.clarification_questions.length && (
            <p>No questions returned for this analysis.</p>
          )}
          {b.clarification_questions.map((q) => (
            <section className="question" key={q.id}>
              <small>
                {q.id} / {q.status} ·{" "}
                {q.related_requirement_ids
                  .map((id) => displayIds.get(id) ?? id)
                  .join(", ")}
              </small>
              <h3>{q.question}</h3>
              {q.user_answer ? (
                <>
                  <p>
                    <b>Saved answer</b> · {q.user_answer}
                  </p>
                  <details>
                    <summary>Answer history</summary>
                    {b.confirmed_answers
                      .filter((a) => a.question_id === q.id)
                      .map((a, i) => (
                        <p key={i}>
                          Answer {i + 1} · {a.answer}
                        </p>
                      ))}
                  </details>
                </>
              ) : (
                <>
                  <p>{q.reason}</p>
                  {b.requirements
                    .filter((r) => q.related_requirement_ids.includes(r.id))
                    .map((r) => (
                      <blockquote key={r.id}>{r.text}</blockquote>
                    ))}
                </>
              )}
              {q.user_answer && notes[q.id] == null ? (
                <button onClick={() => set({ ...notes, [q.id]: "" })}>
                  Revise answer
                </button>
              ) : notes[q.id] === null ? (
                <button onClick={() => set({ ...notes, [q.id]: "" })}>
                  Answer now
                </button>
              ) : (
                <>
                  <label>
                    {q.user_answer ? "Revise answer" : "Your answer"}
                    <textarea
                      maxLength={2000}
                      rows={3}
                      placeholder={
                        q.user_answer || "Add measurable criteria or context…"
                      }
                      value={notes[q.id] ?? ""}
                      onChange={(e) =>
                        set({ ...notes, [q.id]: e.target.value })
                      }
                    />
                  </label>
                  <button
                    onClick={() => {
                      const updated = { ...notes };
                      delete updated[q.id];
                      set({ ...updated, [q.id]: null });
                    }}
                  >
                    {q.user_answer ? "Keep previous answer" : "Skip for now"}
                  </button>
                </>
              )}
            </section>
          ))}
        </div>
        <aside className="panel">
          <h3>Update the brief</h3>
          <p>
            Skipped questions stay open. Only submitted answers appear in the
            brief.
          </p>
          <button
            className="primary"
            disabled={
              !count || count > 50 || count + b.confirmed_answers.length > 100
            }
            onClick={save}
          >
            Submit answers ({count})
          </button>
          {count > 50 && <p>Submit up to 50 answers per round.</p>}
          {count + b.confirmed_answers.length > 100 && (
            <p>History is limited to 100 answers.</p>
          )}
          {b.gaps.length > 0 && <h3>Open gaps</h3>}
          {b.gaps.map((g) => (
            <p key={g.id}>
              <b>{g.id}</b> · {g.description}
            </p>
          ))}
        </aside>
      </div>
    </>
  );
}
