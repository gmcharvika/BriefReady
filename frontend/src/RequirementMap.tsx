import { Suggestion } from "./Suggestion";
import { useWords } from "./language";
import { useMemo, useState, useRef, useEffect } from "react";
import { List, Network, Plus } from "lucide-react";
import {
  names,
  type Project,
  type Relationship,
  type EntityReview,
} from "./projectTypes";
import { createEntity, editEntity, reviewEntity } from "./project";
import {
  graphData,
  types,
  drawable,
  linkState,
  type GraphData,
  type Link,
} from "./graph";
import { Category, GraphCanvas } from "./GraphCanvas";
import "./map.css";

const relations = Object.keys(types) as Relationship["relation"][];
function Editor({
  graph,
  old,
  source,
  close,
  commit,
}: {
  graph: GraphData;
  old?: Link;
  source: string;
  close: () => void;
  commit: (ids: string[], value: Relationship, suggested: boolean) => void;
}) {
  const w = useWords();
  const ref = useRef<HTMLDialogElement>(null);
  const [start, from] = useState(old?.requirements[0].uuid ?? source);
  const [end, to] = useState(old?.requirements[1].uuid ?? "");
  const [kind, type] = useState<Relationship["relation"]>(
    old?.content.relation ?? "depends-on",
  );
  const [suggested, setSuggested] = useState(false);
  const [reason, write] = useState(old?.content.rationale ?? "");
  const [error, fail] = useState("");
  const [discard, ask] = useState(false);
  const [checked, verify] = useState(false);
  const secure = graph.nodes.find(
    (n) => n.r.text === "Project submissions must be secure.",
  );
  const upload = graph.nodes.find((n) =>
    n.r.text.startsWith("Only confirmed teams can upload"),
  );
  const reasonExample =
    "Confidentiality refines the upload workflow by restricting access to stored projects.";
  const dirty =
    start !== (old?.requirements[0].uuid ?? source) ||
    end !== (old?.requirements[1].uuid ?? "") ||
    kind !== (old?.content.relation ?? "depends-on") ||
    reason !== (old?.content.rationale ?? "");
  const cancel = () => (dirty ? ask(true) : close());
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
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
  function field(label: string, value: string, change: (v: string) => void) {
    return (
      <label>
        {label}
        <select
          required
          aria-label={label}
          value={value}
          onChange={(e) => {
            change(e.target.value);
            verify(false);
          }}
        >
          <option value="">{w("Choose a requirement")}</option>
          {graph.nodes.map((n) => (
            <option key={n.uuid} value={n.uuid}>
              {n.displayId} · {n.r.text.slice(0, 70)}
            </option>
          ))}
        </select>
        {value && <small>{graph.byId.get(value)?.r.text}</small>}
      </label>
    );
  }
  return (
    <dialog
      data-unsaved={dirty}
      className="link-editor"
      ref={ref}
      aria-labelledby="link-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <h2 id="link-title">
        {old
          ? old.stale
            ? "Recheck relationship"
            : "Edit relationship"
          : "New relationship"}
      </h2>
      {discard ? (
        <>
          <p>Discard your unsaved changes?</p>
          <button onClick={() => ask(false)}>Keep editing</button>{" "}
          <button onClick={close}>Discard changes</button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (start === end)
              return fail("Choose two different requirements.");
            if (!reason.trim())
              return fail("Explain why these requirements are related.");
            if (
              graph.links.some(
                (l) =>
                  l.uuid !== old?.uuid &&
                  l.review !== "rejected" &&
                  l.content.relation === kind &&
                  ((l.requirements[0].uuid === start &&
                    l.requirements[1].uuid === end) ||
                    (kind === "conflicts-with" &&
                      l.requirements[0].uuid === end &&
                      l.requirements[1].uuid === start)),
              )
            )
              return fail(
                "This relationship already exists. Review or edit its existing record.",
              );
            try {
              commit(
                [start, end],
                {
                  kind: "relationship",
                  relation: kind,
                  rationale: reason.trim(),
                },
                suggested,
              );
            } catch (e) {
              fail(
                e instanceof Error ? e.message : "Unable to save this link.",
              );
            }
          }}
        >
          {!old && secure && upload && !dirty && (
            <Suggestion
              use={() => {
                setSuggested(true);
                from(secure.uuid);
                to(upload.uuid);
                type("refines");
                write(reasonExample);
              }}
            >
              <p>
                {secure.displayId} refines {upload.displayId}. {reasonExample}
              </p>
            </Suggestion>
          )}
          <p>
            Save a pending link for review. Only confirmed links affect
            dependency traversal. Editing a confirmed link withdraws its
            confirmation.
          </p>
          {field("From", start, from)}
          <label>
            {w("Relationship type")}
            <select
              value={kind}
              onChange={(e) => {
                type(e.target.value as Relationship["relation"]);
                verify(false);
              }}
            >
              {relations.map((r) => (
                <option key={r} value={r}>
                  {w(types[r].label)}
                </option>
              ))}
            </select>
          </label>
          <p>{types[kind].hint}</p>
          {field("To", end, to)}
          <label>
            Reason
            <textarea
              required
              maxLength={1000}
              rows={3}
              value={reason}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {old?.stale && (
            <label>
              <input
                type="checkbox"
                required
                checked={checked}
                onChange={(e) => verify(e.target.checked)}
              />{" "}
              {w("I checked both current revisions.")}
            </label>
          )}
          {error && <p role="alert">{w(error)}</p>}
          <div className="map-buttons">
            <button type="button" onClick={cancel}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!!old && !old.stale && !dirty}
            >
              {w("Save pending link")}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

import { impactReport } from "./impact";
export function RequirementMap({
  initialRoot,
  project,
  go,
  update,
}: {
  initialRoot: string;
  project: Project;
  go: (page: number, target?: string) => void;
  update: (next: Project) => void;
}) {
  const w = useWords();
  const graph = useMemo(() => graphData(project), [project]);
  const { nodes, links, byId, incident, revision } = graph;
  const inspector = useRef<HTMLElement>(null);
  const [search, find] = useState("");
  const [category, filter] = useState("");
  const [review, state] = useState("");
  const [relation, kind] = useState("");
  const [selection, pick] = useState(
    initialRoot.replace("node/", "").split("/")[0],
  );
  const [root, setRoot] = useState(
    initialRoot.startsWith("node/") ? "" : initialRoot,
  );
  const impact = useMemo(
    () => (graph.byId.has(root) ? impactReport(project, root) : undefined),
    [project, graph, root],
  );
  const [list, view] = useState(false);
  const [editor, edit] = useState<{ old?: Link }>();
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [limit, more] = useState(12);
  const term = search.trim().toLowerCase();
  const filtered = links.filter((e) => {
    if (relation === "stale") return e.stale;
    if (relation === "pending") return drawable(e) && e.review !== "approved";
    if (relation === "isolated") return drawable(e);
    return drawable(e) && (!relation || e.content.relation === relation);
  });
  const linkedIds = new Set(
    filtered.flatMap((e) => e.requirements.map((r) => r.uuid)),
  );
  const visible = nodes.filter(
    (n) =>
      (!category || n.r.effective_category === category) &&
      (!review || n.review === review) &&
      (!relation ||
        (relation === "isolated"
          ? !linkedIds.has(n.uuid)
          : linkedIds.has(n.uuid))) &&
      (!term ||
        [n.displayId, n.r.text, n.r.source_excerpt].some((s) =>
          s.toLowerCase().includes(term),
        )),
  );
  const ids = new Set(visible.map((n) => n.uuid));
  const edges = filtered.filter(
    (e) => drawable(e) && e.requirements.every((r) => ids.has(r.uuid)),
  );
  const selected = visible.find((n) => n.uuid === selection) ?? visible[0];
  const preferred = initialRoot.split("/")[2];
  const allLinks = selected
    ? [...incident.get(selected.uuid)!].sort(
        (a, b) => Number(b.uuid === preferred) - Number(a.uuid === preferred),
      )
    : [];
  const matches = new Set(filtered);
  const connected =
    relation && relation !== "isolated"
      ? allLinks.filter((e) => matches.has(e))
      : allLinks;
  function reset() {
    filter("");
    state("");
    kind("");
    find("");
    more(12);
  }
  function select(id: string) {
    pick(id);
    more(12);
    notify("");
    fail("");
  }
  function jump(id: string) {
    if (!ids.has(id)) reset();
    select(id);
  }
  function caption(e: Link) {
    const [a, b] = e.requirements;
    return (
      byId.get(a.uuid)!.displayId +
      " " +
      types[e.content.relation].label.toLowerCase() +
      " " +
      byId.get(b.uuid)!.displayId
    );
  }
  function submit(ids: string[], content: Relationship, suggested: boolean) {
    const old = editor?.old;
    const data = {
      content,
      origin: suggested ? ("suggestion" as const) : ("user" as const),
      requirements: ids.map((uuid) => ({
        uuid,
        versionId: byId.get(uuid)!.versionId,
      })),
    };
    const next = old
      ? editEntity(
          project,
          { ...data, previous: old.versionId, uuid: old.uuid },
          "Edited relationship. Review required.",
        )
      : createEntity(project, data, "Created a pending relationship.");
    update(next);
    edit(undefined);
    reset();
    select(ids[0]);
    notify("Link saved for review.");
  }
  function decide(link: Link, next: EntityReview["state"]) {
    try {
      update(
        reviewEntity(
          project,
          { uuid: link.uuid, versionId: link.versionId, state: next },
          next === "approved"
            ? "Confirmed relationship."
            : "Relationship " + next + ".",
        ),
      );
      fail("");
      notify(
        next === "approved"
          ? "Relationship confirmed."
          : "Relationship " + next + ".",
      );
      if (
        next === "rejected" ||
        relation === "pending" ||
        relation === "isolated"
      ) {
        kind("");
        pick(selected.uuid);
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Review failed.");
    }
  }
  if (!nodes.length)
    return (
      <div className="req-map">
        <h1>{w("Requirement map")}</h1>
        <p>
          Analyze a description or open a project to explore its requirements.
        </p>
        <button onClick={() => go(0)}>{w("Go to workspace")}</button>
      </div>
    );
  return (
    <div className="req-map">
      <h1>{w("Requirement map")}</h1>
      <p>
        {w(
          "Inspect a requirement and its evidence. Only relationships recorded in this project appear here.",
        )}
      </p>
      {impact && (
        <div className="map-buttons">
          <strong>Impact from {byId.get(root)?.displayId}</strong> Bold lines
          show one confirmed path per dependent. Filters may hide steps.
          <button onClick={() => setRoot("")}>Clear highlights</button>
          <button onClick={() => go(10, root)}>Return to impact</button>
        </div>
      )}
      <div className="map-tools">
        <label>
          Search map
          <input
            type="search"
            value={search}
            placeholder="ID, text or source"
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <label>
          {w("Category")}
          <select value={category} onChange={(e) => filter(e.target.value)}>
            <option value="">{w("All categories")}</option>
            {Object.entries(names).map(([id, name]) => (
              <option value={id} key={id}>
                {w(name)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {w("Review state")}
          <select value={review} onChange={(e) => state(e.target.value)}>
            <option value="">{w("All states")}</option>
            <option value="pending">{w("Pending")}</option>
            <option value="reviewed">{w("Reviewed")}</option>
            <option value="approved">{w("Approved")}</option>
          </select>
        </label>
        <label>
          Connection
          <select value={relation} onChange={(e) => kind(e.target.value)}>
            <option value="">All types</option>
            <option value="pending">{w("Unconfirmed links")}</option>
            <option value="stale">{w("Stale links")}</option>
            <option value="isolated">{w("No current links")}</option>
            {relations.map((r) => (
              <option key={r} value={r}>
                {w(types[r].label)}
              </option>
            ))}
          </select>
        </label>
        <button onClick={reset}>Clear filters</button>
      </div>
      <div className="map-buttons">
        <button aria-pressed={!list} onClick={() => view(false)}>
          <Network />
          Map
        </button>
        <button aria-pressed={list} onClick={() => view(true)}>
          <List />
          List
        </button>
        {selected && (
          <button onClick={() => inspector.current?.focus()}>
            {w("Inspect selection")}
          </button>
        )}
        <span role="status">
          {visible.length} of {nodes.length} requirements · {edges.length}{" "}
          visible links. {message}
        </span>
      </div>
      {!selected ? (
        <p>No matches. Clear filters to see all requirements.</p>
      ) : (
        <div className="map-columns">
          <div>
            {!list ? (
              <GraphCanvas
                highlight={impact}
                nodes={visible}
                links={edges}
                selected={selected.uuid}
                pick={select}
              />
            ) : (
              <div
                className="map-list"
                tabIndex={0}
                role="region"
                aria-label="Requirements and links"
              >
                <table>
                  <caption>Requirements and visible relationships</caption>
                  <thead>
                    <tr>
                      <th scope="col">{w("Requirement")}</th>
                      <th scope="col">{w("Category and review")}</th>
                      <th scope="col">{w("Links")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((n) => (
                      <tr key={n.uuid}>
                        <th scope="row">
                          <button
                            aria-label={
                              impact?.paths.has(n.uuid)
                                ? n.displayId + " on impact path"
                                : undefined
                            }
                            aria-pressed={selected === n}
                            onClick={() => select(n.uuid)}
                          >
                            {n.displayId}
                          </button>
                          <p>{n.r.text}</p>
                        </th>
                        <td>
                          <Category node={n} />
                          <p>{w(n.review)}</p>
                        </td>
                        <td>
                          {edges
                            .filter((e) =>
                              e.requirements.some((r) => r.uuid === n.uuid),
                            )
                            .map((e) => (
                              <p key={e.uuid}>
                                {caption(e)} · {linkState(e)}
                              </p>
                            ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {relation === "stale" && (
              <p>
                Stale relationships are shown in the inspector only. Recheck
                both endpoints to restore a pending link.
              </p>
            )}
            {!relation && !links.some(drawable) && (
              <p>
                No current links. Use {w("Add relationship")} if you have
                evidence for a connection.
              </p>
            )}
          </div>
          <aside
            ref={inspector}
            tabIndex={-1}
            key={selected.uuid}
            className="map-detail"
            aria-label="Selected requirement"
          >
            <small>
              {revision(selected)} · {w(selected.review)}
            </small>
            <h2>{selected.r.text}</h2>
            <Category node={selected} />
            <details>
              <summary>{w("Source evidence")}</summary>
              <p>{selected.r.source_excerpt || "No excerpt recorded."}</p>
            </details>
            <div className="map-buttons">
              <button onClick={() => go(10, selected.uuid)}>
                {w("Explore impact")}
              </button>
              <button onClick={() => go(1, selected.apiId)}>
                View requirement
              </button>
              <button onClick={() => go(2, selected.uuid)}>
                Related questions
              </button>
              <button onClick={() => go(11, selected.uuid)}>
                {w("Test cases")}
              </button>
              <button onClick={() => go(8, selected.uuid)}>
                {w("View criteria")}
              </button>
            </div>
            <h3>
              {w("Relationships")} ({connected.length})
            </h3>
            <button
              className="primary"
              disabled={nodes.length < 2}
              onClick={() => edit({})}
            >
              <Plus />
              {w("Add relationship")}
            </button>
            {nodes.length < 2 && <p>A link needs two requirements.</p>}
            {error && <p role="alert">{w(error)}</p>}
            {!connected.length && <p>No relationships recorded.</p>}
            {connected.slice(0, limit).map((e) => {
              const other = e.requirements.find(
                (r) => r.uuid !== selected.uuid,
              )!;
              return (
                <section
                  className="map-link"
                  aria-label={caption(e)}
                  key={e.uuid}
                >
                  <strong>{caption(e)}</strong>
                  <p>
                    <b>{linkState(e)}</b> ·{" "}
                    {e.origin === "suggestion"
                      ? "Suggested origin"
                      : e.origin === "import"
                        ? "Imported"
                        : "User entered"}
                  </p>
                  <p>{e.content.rationale}</p>
                  <small>{e.requirements.map(revision).join(" / ")}</small>
                  {e.stale && (
                    <p>
                      Revisions changed. Recheck the link before confirming it.
                    </p>
                  )}
                  <div className="map-buttons">
                    <button onClick={() => jump(other.uuid)}>
                      Go to {byId.get(other.uuid)!.displayId}
                    </button>
                    <button onClick={() => edit({ old: e })}>
                      {e.stale ? "Recheck" : "Edit link"}
                    </button>
                    {!e.stale && e.review !== "rejected" && (
                      <>
                        {e.review === "pending" && (
                          <button onClick={() => decide(e, "reviewed")}>
                            {w("Mark reviewed")}
                          </button>
                        )}
                        {e.review !== "approved" && (
                          <button onClick={() => decide(e, "approved")}>
                            Confirm link
                          </button>
                        )}
                        <button onClick={() => decide(e, "rejected")}>
                          Reject link
                        </button>
                      </>
                    )}
                    {!e.stale && e.review === "rejected" && (
                      <button onClick={() => decide(e, "pending")}>
                        Reopen link
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
            {limit < connected.length && (
              <button onClick={() => more(limit + 12)}>More links</button>
            )}
          </aside>
        </div>
      )}
      {editor && (
        <Editor
          graph={graph}
          source={selected.uuid}
          old={editor.old}
          close={() => edit(undefined)}
          commit={submit}
        />
      )}
    </div>
  );
}
