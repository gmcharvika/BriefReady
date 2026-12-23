import { useWords } from "./language";
import { useMemo, useState } from "react";
import type { Project, ReportSettings } from "./projectTypes";
import {
  headings,
  keys,
  settings,
  report,
  markdown,
  reportCSV,
} from "./report";
import { download, docx } from "./reportDownload";
import { checkSafeText } from "./project";
import { Printer } from "lucide-react";
import "./report.css";
export function Document({
  guided,
  project,
  configure,
  go,
}: {
  guided: boolean;
  project: Project;
  configure: (s: ReportSettings) => void;
  go: (i: number) => void;
}) {
  const w = useWords();
  const {
    snapshot: s,
    json,
    readiness,
  } = useMemo(() => report(project), [project]);
  const config = settings(project);
  const [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  function update(patch: Partial<ReportSettings>) {
    try {
      checkSafeText(JSON.stringify(patch));
      fail("");
      configure({ ...config, ...patch });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const file =
    (s.title.replace(/[^a-z0-9_-]+/gi, "-").slice(0, 80) || "BriefReady") +
    "-SRS";
  async function word() {
    setBusy(true);
    fail("");
    try {
      download(file + ".docx", await docx(s), "");
    } catch {
      fail("Could not prepare DOCX. Try fewer sections or use Markdown.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="srs">
      <div className="tools srs-settings">
        <h2>{w("Prepare a specification")}</h2>
        <p>
          {guided
            ? "Choose Draft to include work still to check. Choose Only accepted work to leave out requirements that have not been accepted. The document uses professional terms for sharing."
            : "Choose the content for this revision. Save your project to keep these settings."}
        </p>
        <div className="map-tools">
          {(["title", "author", "version"] as const).map((field, i) => (
            <label key={field}>
              {["Document title", "Author", "Version"][i]}
              <input
                maxLength={[180, 120, 40][i]}
                placeholder={field === "title" ? s.title : "Not provided"}
                value={config[field]}
                onChange={(e) => update({ [field]: e.target.value })}
              />
            </label>
          ))}
          <label>
            Content
            <select
              value={config.approvedOnly ? "approved" : "draft"}
              onChange={(e) =>
                update({ approvedOnly: e.target.value === "approved" })
              }
            >
              <option value="draft">Draft</option>
              <option value="approved">{w("Approved content")}</option>
            </select>
          </label>
        </div>
        {guided && (
          <p className="plain-help">
            Requirements awaiting approval:{" "}
            {project.identities.filter((i) => i.review !== "approved").length}.{" "}
            Unresolved questions:{" "}
            {project.brief?.unresolved_questions_count ?? 0}.
          </p>
        )}
        <details>
          <summary>
            Report sections ({config.sections.length} of {keys.length})
          </summary>
          <fieldset>
            <legend>Include at least one section</legend>
            {keys.map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={config.sections.includes(k)}
                  disabled={
                    config.sections.length === 1 && config.sections.includes(k)
                  }
                  onChange={(e) =>
                    update({
                      sections: e.target.checked
                        ? [...config.sections, k]
                        : config.sections.filter((x) => x !== k),
                    })
                  }
                />
                {w(headings[k])}
              </label>
            ))}
          </fieldset>
        </details>
        <div className="ac-source">
          <strong>{w("Readiness checks")}</strong>
          {guided ? (
            <p>
              Missing details across the project · {project.brief?.gaps.length}.
              This document includes {readiness.selected} product needs. Missing
              original words · {readiness.missing}. Without complete, accepted
              test plans · {readiness.uncovered}.
            </p>
          ) : (
            <>
              <p>{s.cover[7]}</p>
              <p>{s.cover[8]}</p>
            </>
          )}
          <div className="map-buttons">
            <button onClick={() => go(12)}>{w("Inspect matrix")}</button>
            <button onClick={() => go(7)}>{w("Review quality")}</button>
            <button onClick={() => go(2)}>{w("Open questions")}</button>
          </div>
        </div>
        <div data-walk="exports" className="map-buttons">
          <button className="primary" onClick={() => window.print()}>
            <Printer />
            Print / PDF
          </button>
          <button disabled={busy} onClick={word}>
            {busy ? "Preparing DOCX..." : "DOCX"}
          </button>
          <button
            onClick={() => download(file + ".md", markdown(s), "text/markdown")}
          >
            Markdown
          </button>
          <button
            onClick={() =>
              download(
                file + ".json",
                JSON.stringify(json, null, 2),
                "application/json",
              )
            }
          >
            JSON
          </button>
          <button
            onClick={() => download(file + ".csv", reportCSV(s), "text/csv")}
          >
            CSV
          </button>
        </div>
        {error && <p role="alert">{w(error)}</p>}
        {!config.approvedOnly && config.sections.length === keys.length && (
          <p>
            {guided
              ? "Choose PDF for printing, DOCX for editing in Word or CSV for a spreadsheet. Use Save project to keep a copy you can reopen here."
              : "Full draft JSON also includes the source brief, requirement records and approved criteria for compatibility."}
          </p>
        )}
      </div>
      <article aria-label={w("Specification preview")}>
        <header data-walk="preview" className="srs-cover">
          <small>{s.cover[0]}</small>
          <h1>{s.title}</h1>
          {s.cover.slice(2).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </header>
        {s.sections.map(({ heading, groups, key, columns }) => (
          <section key={key}>
            <h2>{heading}</h2>
            {!groups.length ? (
              <p>None included</p>
            ) : columns.length ? (
              <div
                className="srs-table"
                tabIndex={0}
                role="region"
                aria-label={heading}
              >
                <table>
                  <thead>
                    <tr>
                      {columns.map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((row, i) => (
                      <tr key={i}>
                        {row.map((v, j) => (
                          <td key={j}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              groups.map((group, i) => (
                <div key={i} className="entry">
                  {group.map((line, j) => (
                    <p
                      key={j}
                      className={
                        line.startsWith("Confirmed answer") ? "criterion" : ""
                      }
                    >
                      {line}
                    </p>
                  ))}
                </div>
              ))
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
