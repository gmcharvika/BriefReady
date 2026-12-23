import { useWords } from "./language";
import { useMemo, useState } from "react";
import type { Project } from "./projectTypes";
import { caseId, acId } from "./cases";
import {
  matrixData,
  cells,
  linkStatus,
  relationText,
  matrixCSV,
  type Row,
} from "./matrix";
import { download } from "./reportDownload";
import "./report.css";

const filters: Record<string, (r: Row) => boolean> = {
  "All requirements": () => true,
  "Without source": (r) => !r.original.source_excerpt.trim(),
  "Without approved criteria": (r) =>
    !r.criteria.some((e) => linkStatus(e) === "Approved"),
  "Without coverage": (r) => !r.covered,
  Covered: (r) => r.covered,
  "Open questions": (r) => r.linked.some((q) => q.status === "open"),
  "Proposed links": (r) =>
    r.entities.some((e) => linkStatus(e).startsWith("Proposed")),
  "Stale links": (r) => r.entities.some((e) => e.stale),
  "Human approved": (r) => r.n.review === "approved",
  "Awaiting approval": (r) => r.n.review !== "approved",
};
export function Matrix({
  project,
  go,
}: {
  project: Project;
  go: (page: number, id?: string) => void;
}) {
  const w = useWords();
  const m = useMemo(() => matrixData(project), [project]);
  const [query, search] = useState(""),
    [filter, show] = useState("All requirements");
  const visible = m.rows.filter(
    (r) =>
      filters[filter](r) &&
      (!query.trim() ||
        cells(m, r)
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  if (!m.rows.length)
    return (
      <section>
        <h2>{w("Traceability matrix")}</h2>
        <p>
          Analyze a brief to follow requirements from their sources to tests.
        </p>
        <button onClick={() => go(0)}>{w("Go to workspace")}</button>
      </section>
    );
  return (
    <section className="rtm">
      <h2>{w("Traceability matrix")}</h2>
      <p>
        {w(
          "Follow each requirement from its original evidence to its test designs. Coverage requires approved criteria and a current approved test for each. It says nothing about execution.",
        )}
      </p>
      <div className="tc-counts">
        {["Without source", "Open questions", "Stale links", "Covered"].map(
          (k) => (
            <div key={k}>
              <strong>
                {m.rows.filter(filters[k]).length} / {m.rows.length}
              </strong>
              {w(k)}
            </div>
          ),
        )}
      </div>
      <div className="map-tools">
        <label>
          {w("Search matrix")}
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Wording, ID, answer or category"
          />
        </label>
        <label>
          {w("Show requirements")}
          <select value={filter} onChange={(e) => show(e.target.value)}>
            {Object.keys(filters).map((k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={!visible.length}
          onClick={() =>
            download("traceability.csv", matrixCSV(m, visible), "text/csv")
          }
        >
          {w("Export matrix CSV")}
        </button>
      </div>
      <p role="status">
        {visible.length} matching requirements · Select a link to inspect its
        evidence.
      </p>
      {!!visible.length && (
        <div
          className="rtm-table"
          tabIndex={0}
          role="region"
          aria-label={w("Scrollable traceability matrix")}
        >
          <table>
            <thead>
              <tr>
                {[
                  "Requirement",
                  "Source & classification",
                  "Clarifications",
                  "Criteria",
                  "Tests",
                  "Relationships",
                ].map((h) => (
                  <th scope="col" key={h}>
                    {w(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.n.uuid}>
                  <th scope="row">
                    <button onClick={() => go(1, r.n.apiId)}>
                      {r.revision}
                    </button>
                    {r.n.r.text}
                    <small>
                      {w(r.n.review)} ·{" "}
                      {w(r.covered ? "Covered" : "Not covered")}
                    </small>
                  </th>
                  <td>
                    {r.original.source_excerpt || "Missing source"}
                    <small>{r.provenance}</small>
                  </td>
                  <td>
                    {r.linked.length
                      ? r.linked.map((q) => (
                          <button
                            key={q.id}
                            onClick={() => go(2, r.n.uuid + "/" + q.id)}
                          >
                            {q.id} · {w(q.status)}
                            <small>
                              {q.question} {q.user_answer}
                            </small>
                          </button>
                        ))
                      : "None linked"}
                  </td>
                  <td>
                    {r.criteria.length ? (
                      r.criteria.map((c) => (
                        <button
                          key={c.uuid}
                          data-link={linkStatus(c)}
                          onClick={() => go(8, r.n.uuid + "/" + c.uuid)}
                        >
                          {acId(c)} · {linkStatus(c)}
                        </button>
                      ))
                    ) : (
                      <button onClick={() => go(8, r.n.uuid)}>
                        {w("Missing criteria")}
                      </button>
                    )}
                  </td>
                  <td>
                    {r.tests.length ? (
                      r.tests.map((t) => (
                        <button
                          key={t.uuid}
                          data-link={linkStatus(t)}
                          onClick={() => go(11, t.uuid)}
                        >
                          {caseId(t)} · {linkStatus(t)}
                          <small>
                            {t.content.criteria.map(acId).join(", ")} ·
                            Execution {t.result?.outcome ?? "not recorded"}
                          </small>
                        </button>
                      ))
                    ) : (
                      <button onClick={() => go(11, r.n.uuid)}>
                        Missing tests
                      </button>
                    )}
                  </td>
                  <td>
                    {r.relationships.length ? (
                      r.relationships.map((l) => (
                        <button
                          key={l.uuid}
                          data-link={linkStatus(l)}
                          onClick={() =>
                            go(9, "node/" + r.n.uuid + "/" + l.uuid)
                          }
                        >
                          {relationText(m, l)} · {linkStatus(l)}
                        </button>
                      ))
                    ) : (
                      <button onClick={() => go(9, "node/" + r.n.uuid)}>
                        None linked
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
