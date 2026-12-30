import { Suggestion } from "./Suggestion";
import { useWords } from "./language";
import { useMemo, useState } from "react";
import type { Project, Impact, Pin } from "./projectTypes";
import {
  applyProposal,
  discardProposal,
  impactReport,
  proposals,
  saveProposal,
} from "./impact";
import { types, linkState } from "./graph";
import "./impact.css";

export type Scenario = {
  root: string;
  id: string;
  operation: Impact["operation"];
  text: string;
  why: string;
};
type Props = {
  project: Project;
  initial: string;
  draft?: Scenario;
  setDraft: (d?: Scenario) => void;
  go: (page: number, id?: string) => void;
  update: (before: Project, next: Project) => void;
};

export function Analyzer({
  project,
  initial,
  draft,
  setDraft,
  go,
  update,
}: Props) {
  const w = useWords();
  const [selection, select] = useState({
    root: initial.split("/")[0],
    id: initial.split("/")[1] ?? "",
  });
  const [review, check] = useState<{ ref: Pin; head: string | null }>();
  const [message, tell] = useState(""),
    [error, fail] = useState("");
  const saved = useMemo(() => proposals(project), [project]);
  const requested = draft ?? selection;
  const old = saved.find((s) => s.uuid === requested.id);
  const root = project.identities.find((i) => i.uuid === requested.root)?.uuid;
  const id = root ?? project.identities[0]?.uuid;
  const report = useMemo(
    () => (id ? impactReport(project, id) : undefined),
    [project, id],
  );
  if (!report || !id)
    return (
      <section>
        <h2>{w("What if a requirement changes?")}</h2>
        <p>Analyze a brief to explore its connections.</p>
        <button onClick={() => go(0)}>{w("Go to workspace")}</button>
      </section>
    );
  if (draft && !root)
    return (
      <section>
        <p>
          The original requirement is unavailable. Copy your draft before
          clearing it.
        </p>
        <p>{draft.text}</p>
        <p>{draft.why}</p>
        <button onClick={() => setDraft()}>Clear draft</button>
      </section>
    );
  const { graph, routes, relationships, evidence, questions, reopen } = report;
  const node = graph.byId.get(id)!;
  const base = old?.requirements[0];
  const previous =
    base &&
    project.history
      .find((e) => e.id === base.versionId)
      ?.versions.find((v) => v.uuid === id);
  const value: Scenario = draft ?? {
    root: id,
    id: old?.uuid ?? "",
    operation: old?.content.operation ?? "wording",
    text: old?.content.proposed ?? node.r.text,
    why: old?.content.rationale ?? "",
  };
  const { operation, text, why } = value;
  const wording = operation === "wording";
  const proposed = operation === "deletion" ? "Remove " + node.displayId : text;
  const example = saved.find(
    (s) =>
      s.requirements[0].uuid === id &&
      s.content.operation === "wording" &&
      s.requirements[0].versionId === node.versionId,
  );
  const ready = old && !old.stale && !draft && wording;
  function reset(root: string, id = "") {
    select({ root, id });
    setDraft();
    check(undefined);
    fail("");
    tell("");
  }
  function choose(root: string, id = "") {
    if (!draft || window.confirm("Discard unsaved proposal edits?"))
      reset(root, id);
  }
  function edit(patch: Partial<Scenario>) {
    setDraft({ ...value, ...patch });
    check(undefined);
    tell("");
    fail("");
  }
  function commit(action: "save" | "discard" | "apply") {
    try {
      const next =
        action === "save"
          ? saveProposal(project, value.root, operation, proposed, why, old)
          : action === "discard" && old
            ? discardProposal(project, old)
            : action === "apply" && review && ready
              ? applyProposal(project, review.ref, review.head)
              : null;
      if (!next) return;
      update(project, next);
      reset(
        value.root,
        action === "save" ? next.history.at(-1)?.change?.uuid : "",
      );
      tell(
        action === "save"
          ? "Proposal saved in this project. Download the project to keep it."
          : action === "discard"
            ? "Proposal discarded. History retained."
            : "Wording applied. Review reopened for affected decisions. Earlier labels and source excerpts retained.",
      );
    } catch (err) {
      fail((err as Error).message);
      check(undefined);
    }
  }
  const direct = routes.filter((r) => r.level === "Direct").length;
  return (
    <section className="req-map impact">
      <h2>{w("What if this changes?")}</h2>
      <p>
        {w(
          "Explore a scenario locally. Only saved proposals travel with the project. A preview leaves the brief untouched.",
        )}
      </p>
      <div className="map-tools">
        <label>
          {w("Requirement")}
          <select value={id} onChange={(e) => choose(e.target.value)}>
            {graph.nodes.map((n) => (
              <option key={n.uuid} value={n.uuid}>
                {n.displayId} · {n.r.text.slice(0, 70)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {w("Proposal")}
          <select
            value={old?.uuid ?? ""}
            onChange={(e) =>
              choose(
                saved.find((s) => s.uuid === e.target.value)?.requirements[0]
                  .uuid ?? id,
                e.target.value,
              )
            }
          >
            <option value="">{w("New proposal")}</option>
            {saved.map((s) => (
              <option key={s.uuid} value={s.uuid}>
                {graph.revision(s.requirements[0])} ·{" "}
                {s.stale ? "Stale" : s.content.operation} ·{" "}
                {s.content.proposed.slice(0, 45)} ({s.uuid.slice(0, 6)})
              </option>
            ))}
          </select>
        </label>
        <label>
          {w("Change type")}
          <select
            value={operation}
            onChange={(e) =>
              edit({
                operation: e.target.value as Scenario["operation"],
                text: operation === "deletion" ? node.r.text : text,
              })
            }
          >
            <option value="wording">Replace wording</option>
            <option value="deletion">{w("Deletion · preview only")}</option>
            <option value="preview">Other · preview only</option>
          </select>
        </label>
      </div>
      {draft && initial && initial !== id && (
        <p>
          Your unsaved draft is still open. Use the requirement selector to
          switch.
        </p>
      )}
      {old?.stale && (
        <aside role="alert">
          Stale proposal · Review the current paths and save a revision before
          applying.{" "}
          {previous && base?.versionId !== node.versionId && (
            <p>
              {w("Earlier baseline ·")} {previous.requirement.text}
            </p>
          )}
        </aside>
      )}
      {example && !old && !draft && (
        <Suggestion
          label={
            example.stale
              ? "Earlier proposal · review required"
              : "Saved proposal"
          }
          use={() =>
            edit({
              operation: "wording",
              text: example.content.proposed,
              why: example.content.rationale,
              id: example.uuid,
            })
          }
        >
          <p>
            {example.content.proposed} {example.content.rationale}
          </p>
          Preview only. Reset edits to leave the saved proposal unchanged.
        </Suggestion>
      )}
      <div className="impact-pair">
        <article>
          <strong>
            Current · {graph.revision(node)} · {w(node.review)}
          </strong>
          <p>{node.r.text}</p>
          <small>Source · {node.r.source_excerpt || "No excerpt"}</small>
        </article>
        <article>
          <label>
            {w("Proposed")} {wording ? "wording" : "scenario"}
            <textarea
              rows={4}
              readOnly={operation === "deletion"}
              value={proposed}
              maxLength={wording ? 1000 : 2000}
              onChange={(e) => edit({ text: e.target.value })}
            />
          </label>
          <label>
            Reason for change
            <textarea
              rows={2}
              maxLength={1000}
              value={why}
              onChange={(e) => edit({ why: e.target.value })}
            />
          </label>
        </article>
      </div>
      <div className="map-buttons">
        <button
          onClick={() => commit("save")}
          disabled={!!old && !draft && !old.stale}
        >
          {old ? "Save revision" : "Save proposal"}
        </button>
        {draft && (
          <button onClick={() => reset(id, selection.id)}>Reset edits</button>
        )}
        {old && (
          <button
            onClick={() => {
              if (
                window.confirm(
                  "Discard this proposal and any edits? History will be retained.",
                )
              )
                commit("discard");
            }}
          >
            Discard proposal
          </button>
        )}
        {draft && <small>Unsaved preview</small>}
      </div>
      <p role="status">{message}</p>
      {error && <p role="alert">{w(error)}</p>}
      <div className="impact-total">
        <strong>
          {direct} direct · {routes.length - direct - 1} indirect ·{" "}
          {reopen.length} reviews to reopen
        </strong>
        <button onClick={() => go(9, id)}>{w("Show paths on map")}</button>
      </div>
      <p>
        {w(
          "Only confirmed, current links carry impact. Follow dependencies back to the requirements that need this one, including refinements. Conflicts work both ways. One shortest path is shown per requirement.",
        )}
      </p>
      {routes.length === 1 && (
        <p>
          {w("No confirmed dependents found. Missing links can hide impacts.")}
        </p>
      )}
      {routes.map(({ node: n, level, reason }) => (
        <article key={n.uuid}>
          <strong>
            {level} · {reason}
          </strong>
          <p>{n.r.text}</p>
          {n.review === "pending"
            ? "Already pending"
            : n.review + " → pending"}{" "}
          · {n.uuid === id ? "Selected for change" : "Wording stays unchanged"}
        </article>
      ))}
      <details open>
        <summary>
          {w("Relationships")} ({relationships.length})
        </summary>
        {relationships.map(({ link: l, reason }) => (
          <p key={l.uuid}>
            <b>{linkState(l)}</b> · {graph.revision(l.requirements[0])}{" "}
            {types[l.content.relation].label.toLowerCase()}{" "}
            {graph.revision(l.requirements[1])}. {reason} {l.content.rationale}
          </p>
        ))}
      </details>
      <details open>
        <summary>
          {w("Criteria and tests to revisit")} ({evidence.length})
        </summary>
        {evidence.map(({ entity: e, reason }) => {
          const c = e.content;
          return (
            <p key={e.uuid}>
              <b>
                {c.kind} {e.uuid.slice(0, 8)} · {w(e.review)} → stale
              </b>{" "}
              · {reason}.{" "}
              {c.kind === "criterion" ? (
                [c.condition, c.expected, c.threshold, c.units].join(" ")
              ) : c.kind === "test" ? (
                <>
                  {[c.given, c.when, c.then, e.result?.outcome].join(" ")}{" "}
                  <button onClick={() => go(11, e.uuid)}>
                    {w("Inspect test")} {e.uuid.slice(0, 8)}
                  </button>
                </>
              ) : (
                ""
              )}
            </p>
          );
        })}
      </details>
      <details open>
        <summary>
          Related questions · answers retained ({questions.length})
        </summary>
        {questions.map(({ q, related }) => (
          <p key={q.id}>
            {related.join(", ")} · {q.question} · {q.user_answer || w(q.status)}
          </p>
        ))}
      </details>
      <aside>
        {!wording ? (
          "Preview only. This scenario cannot be applied."
        ) : (
          <>
            Applying changes only {node.displayId}. Earlier predictions, answers
            and excerpts remain for review. Other proposals need refreshing. No
            dependent wording is edited.
            {ready ? (
              review ? (
                <div className="map-buttons">
                  <button onClick={() => commit("apply")}>
                    Apply wording to {node.displayId}
                  </button>
                  <button onClick={() => check(undefined)}>
                    Cancel application
                  </button>
                </div>
              ) : (
                <div className="map-buttons">
                  <button
                    onClick={() =>
                      check({
                        head: project.headRevisionId,
                        ref: { uuid: old.uuid, versionId: old.versionId },
                      })
                    }
                  >
                    I reviewed the comparison and impact
                  </button>
                </div>
              )
            ) : (
              <p>Save current wording changes to enable review.</p>
            )}
          </>
        )}
      </aside>
    </section>
  );
}
