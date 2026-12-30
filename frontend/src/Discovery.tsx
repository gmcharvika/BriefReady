import { Suggestion } from "./Suggestion";
import { useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Lightbulb,
  Pencil,
} from "lucide-react";
import type { Discovery, DiscoveryAnswer } from "./projectTypes";
import {
  answerText,
  describe,
  needsReview,
  prompts,
  steps,
  suggestions,
  type Topic,
} from "./intake";

type Props = { d: Discovery; set: (d: Discovery) => void };

function Question({ topic, d, set }: Props & { topic: Topic }) {
  const prompt = prompts[topic];
  const answer = d.answers[topic];
  const options = suggestions(topic, d.answers);
  const update = (patch: Partial<DiscoveryAnswer>) =>
    set({ ...d, answers: { ...d.answers, [topic]: { ...answer, ...patch } } });
  return (
    <fieldset>
      <legend>{prompt.title}</legend>
      {options.length > 0 && (
        <>
          <p>
            Suggestions ·{" "}
            {topic === "kind" ? "Choose one" : "Choose any that apply"}
          </p>
          <div className="suggestions">
            {options.map((option) => {
              const chosen = answer.selected.includes(option);
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={chosen}
                  disabled={!chosen && answer.selected.length >= 6}
                  onClick={() =>
                    update({
                      selected: chosen
                        ? answer.selected.filter((x) => x !== option)
                        : topic === "kind"
                          ? [option]
                          : [...answer.selected, option],
                    })
                  }
                >
                  {chosen && <Check aria-hidden="true" />}
                  {option}
                </button>
              );
            })}
          </div>
          {answer.selected.length >= 6 && (
            <p role="status">
              Six choices selected. Remove one or add details below.
            </p>
          )}
        </>
      )}
      <label>
        {prompt.label} · your own words
        <textarea
          rows={2}
          maxLength={600}
          value={answer.custom}
          onChange={(e) => update({ custom: e.target.value })}
        />
      </label>
      {topic === "purpose" && (
        <Suggestion
          disabled={!!answer.custom}
          use={() =>
            update({
              custom:
                "Help college teams register, submit projects and receive feedback from judges.",
            })
          }
        >
          Help college teams register, submit projects and receive feedback from
          judges.
        </Suggestion>
      )}
      <div className="guide-help">
        <details>
          <summary aria-label={"Help and example for " + prompt.label}>
            <Lightbulb aria-hidden="true" /> Help and example
          </summary>
          <p>{prompt.hint}</p>
        </details>
        <small>{answer.custom.length} / 600</small>
      </div>
    </fieldset>
  );
}

export function Progress({ d, set }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const title = heading.current;
    title?.focus();
    if (title && title.getBoundingClientRect().top < 72)
      title.scrollIntoView({ block: "start" });
  }, [d.step]);
  const count = steps.length + 1;
  return (
    <div className="guide-progress">
      <h2 tabIndex={-1} ref={heading}>
        <small>
          Step {d.step + 1} of {count}
        </small>
        {steps[d.step]?.title ?? "Review your description"}
      </h2>
      <progress
        aria-label="Discovery progress"
        value={d.step + 1}
        max={count}
      />
      {d.step === steps.length ? (
        <p>
          Check the text below. Only the project description goes to analysis.
          Editing it leaves your answers intact.
        </p>
      ) : (
        <p>
          Select only what you want or write your own answers. Leave anything
          uncertain blank. Examples stay out of your description.
        </p>
      )}
      {d.step === steps.length && (
        <button type="button" onClick={() => set({ ...d, step: d.step - 1 })}>
          <ArrowLeft /> Back
        </button>
      )}
    </div>
  );
}

export function AnswerList({ d, set }: Props) {
  return (
    <div className="answer-list">
      <h3>Your answers</h3>
      {steps.map(({ title, topics }, i) => {
        const summary = topics
          .map((t) => answerText(d.answers, t))
          .filter(Boolean)
          .join(" · ");
        return (
          <button
            type="button"
            key={title}
            aria-label={"Edit " + title}
            aria-describedby={"answer-" + i}
            aria-current={i === d.step ? "step" : undefined}
            onClick={() => set({ ...d, step: i })}
          >
            <span>
              {title}
              <small id={"answer-" + i}>{summary || "No answer"}</small>
            </span>
            {summary ? (
              <Pencil aria-hidden="true" />
            ) : (
              <ChevronRight aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Questions({ d, set }: Props) {
  const step = steps[d.step];
  const answered = step.topics.some((t) => answerText(d.answers, t));
  const last = d.step === steps.length - 1;
  return (
    <div className="columns guide">
      <section>
        <Progress d={d} set={set} />
        <div className="guide-card">
          {step.topics.map((topic) => (
            <Question key={topic} topic={topic} d={d} set={set} />
          ))}
        </div>
        <div className="guide-actions">
          {d.step > 0 && (
            <button
              type="button"
              onClick={() => set({ ...d, step: d.step - 1 })}
            >
              <ArrowLeft /> Back
            </button>
          )}
          {!last && (
            <button
              type="button"
              onClick={() => set({ ...d, step: steps.length })}
            >
              Review now
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => set({ ...d, step: d.step + 1 })}
          >
            {!answered ? "Skip for now" : last ? "Review description" : "Next"}{" "}
            <ArrowRight />
          </button>
        </div>
      </section>
      <aside>
        <AnswerList d={d} set={set} />
        <p>
          Guidance runs on this device. Save your draft from Project files to
          continue later.
        </p>
      </aside>
    </div>
  );
}

export function Reconcile({ d, set }: Props) {
  if (!d.edit || !needsReview(d)) return null;
  const generated = describe(d.answers);
  return (
    <section className="guide-reconcile">
      <h3>Your answers changed after you edited the description</h3>
      <p>
        Compare the updated draft here with your edits below. Choose which text
        to use before analyzing.
      </p>
      <blockquote>{generated || "No answers selected."}</blockquote>
      <div className="guide-actions">
        <button type="button" onClick={() => set({ ...d, edit: null })}>
          Replace edits with updated draft
        </button>
        <button
          type="button"
          onClick={() => set({ ...d, edit: { generated, text: d.edit!.text } })}
        >
          Keep my edited text
        </button>
      </div>
    </section>
  );
}
