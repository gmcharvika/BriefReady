import type { Project } from "./projectTypes";
import { approvedCriteria } from "./criteria";
import { Download, Printer } from "lucide-react";
import { comparison, modeOf, modes, type Brief } from "./api";
function download(filename: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function Document({
  project,
  displayIds,
  brief: b,
  name,
  approved,
  reviewed,
  originals,
}: {
  project: Project;
  displayIds: Map<string, string>;
  brief: Brief;
  name: string;
  approved: string[];
  reviewed: string[];
  originals: Brief["requirements"];
}) {
  const criteria = approvedCriteria(project);
  const title = modes[modeOf(b)] + " · " + b.brief_id;
  const edited = new Set(
    project.history
      .filter((e) => e.source === "application")
      .flatMap((e) => e.versions.map((v) => v.uuid)),
  );
  const records = b.requirements.map((r) => {
    const source = originals.find((x) => x.id === r.id) || r;
    const links = b.clarification_questions
      .filter((q) => q.related_requirement_ids.includes(r.id))
      .map((q) => ({
        id: q.id,
        question: q.question,
        status: q.status,
        answer: q.user_answer,
        history: b.confirmed_answers
          .filter((a) => a.question_id === q.id)
          .map((a) => a.answer),
      }));
    return {
      id: r.id,
      displayId: displayIds.get(r.id),
      ...(project.identities.some((i) => i.apiId === r.id && edited.has(i.uuid))
        ? { manualWordingHistory: true }
        : {}),
      original: source,
      current: r,
      links,
      reviewed: reviewed.includes(r.id),
      approved: approved.includes(r.id),
    };
  });
  const sections: [string, string[][]][] = [
    [
      "Project overview",
      [
        [b.original_description],
        ...records
          .filter((r) => r.manualWordingHistory)
          .map((r) => [
            r.displayId +
              " has manual wording history. Earlier predictions and source excerpts may predate edits.",
          ]),
        [
          b.mode === "offline_demo"
            ? "Simulated extraction and category suggestions. Classification uses the trained ML model without a Gemini cross-check."
            : b.mode === "ml_only"
              ? "Local sentence splitting and independent ML classification."
              : "Gemini extraction with independent ML classification.",
          "Model labels are uncalibrated. Confirmed answers and model matches do not imply requirement approval.",
        ],
      ],
    ],
    ...["Functional requirements", "Non-functional requirements"].map(
      (heading, i): [string, string[][]] => [
        heading,
        records
          .filter(
            ({ current: r }) => (r.effective_category === "F") === (i === 0),
          )
          .map(({ current: r, original: source, links, reviewed }) => [
            (displayIds.get(r.id) === r.id
              ? r.id
              : displayIds.get(r.id) + " (source " + r.id + ")") +
              " · " +
              r.effective_category_name,
            source.text === source.source_excerpt
              ? "Original source: " + source.text
              : source.text,
            ...(source.text !== r.text ? ["Updated wording · " + r.text] : []),
            source.text !== source.source_excerpt
              ? "Original source: " + source.source_excerpt
              : "",
            ...links.map((q) =>
              q.answer
                ? "Confirmed answer · " + q.id + " · " + q.answer
                : "Open clarification · " + q.id + " · " + q.question,
            ),
            "ML · " +
              r.ml_prediction.predicted_name +
              " / " +
              (r.demo_suggested_category
                ? "Demo " + r.demo_suggested_category
                : r.gemini_suggested_category
                  ? "Gemini " + r.gemini_suggested_category
                  : "No suggestion") +
              " · " +
              (r.demo_suggested_category
                ? r.demo_suggested_category === r.ml_prediction.predicted_label
                  ? "Demo match"
                  : "Demo disagreement"
                : comparison(r)),
            ...(source.ml_prediction.predicted_label !==
              r.ml_prediction.predicted_label ||
            source.gemini_suggested_category !== r.gemini_suggested_category
              ? [
                  "Initial ML · " +
                    source.ml_prediction.predicted_label +
                    " / Initial suggestion · " +
                    (source.gemini_suggested_category ||
                      source.demo_suggested_category ||
                      "None"),
                ]
              : []),
            r.user_corrected_category
              ? "User correction · " + r.user_corrected_category
              : "",
            reviewed ? "Reviewed" : "Pending review",
            "Backend status · " +
              r.status.replaceAll("_", " ") +
              (r.needs_review ? " · Needs review" : "") +
              " · " +
              (approved.includes(r.id)
                ? "Human approved"
                : "No human approval"),
            r.agreement_status === "ml_only" ? "" : r.review_reason || "",
          ]),
      ],
    ),
    [
      "Approved acceptance criteria",
      criteria.map((c) => [
        c.requirements
          .map((r) => r.displayId + " (revision " + r.revision + ")")
          .join(", ") +
          " / " +
          c.uuid,
        "Condition: " + c.content.condition,
        "Expected result: " + c.content.expected,
        c.content.threshold
          ? "Target: " +
            [c.content.threshold, c.content.units].filter(Boolean).join(" ")
          : "",
        "Origin: " + c.origin + " / Approval does not establish test success.",
        ...c.requirements.flatMap((r) =>
          r.answers.map(
            (a) => "Evidence: " + r.displayId + " / " + a.id + " / " + a.answer,
          ),
        ),
      ]),
    ],
    [
      "Answer history",
      b.confirmed_answers.map((a, i) => [
        (b.confirmed_answers
          .slice(i + 1)
          .some((x) => x.question_id === a.question_id)
          ? "Previous · "
          : "Current · ") +
          a.question_id +
          " · " +
          b.clarification_questions.find((q) => q.id === a.question_id)
            ?.question,
        a.answer,
      ]),
    ],
    [
      "User corrections",
      b.user_corrections.map((c) => [
        (displayIds.get(c.requirement_id) ?? c.requirement_id) +
          " → " +
          c.corrected_category,
        c.reason || "",
      ]),
    ],
    [
      "Unresolved questions",
      b.clarification_questions
        .filter((q) => q.status === "open")
        .map((q) => [
          q.id +
            " · " +
            q.related_requirement_ids
              .map((id) => displayIds.get(id) ?? id)
              .join(", "),
          q.question,
          q.reason,
        ]),
    ],
    [
      "Open gaps",
      b.gaps.map((g) => [g.id + " · " + g.severity, g.description]),
    ],
  ];
  const file = name.replace(/[^a-z0-9_-]+/gi, "-");
  const escape = (v: string) =>
    v.replace(/[\\`*_{}[\]()#+.!<>|~]/g, "\\$&").replace(/\n/g, "  \n");
  const markdown = [
    "# " + escape(name),
    "BriefReady · " + escape(title),
    ...sections.flatMap(([h, items]) => [
      "## " + h,
      ...(items.length
        ? items.map((group) => group.filter(Boolean).map(escape).join("  \n"))
        : ["None"]),
    ]),
  ].join("\n\n");
  return (
    <>
      <div className="actions tools">
        <button
          onClick={() => download(file + ".md", markdown, "text/markdown")}
        >
          <Download />
          Markdown
        </button>
        <button
          onClick={() =>
            download(
              file + ".json",
              JSON.stringify(
                {
                  projectName: name,
                  sessionApprovals: approved,
                  requirementRecords: records,
                  approvedAcceptanceCriteria: criteria,
                  brief: b,
                },
                null,
                2,
              ),
              "application/json",
            )
          }
        >
          <Download />
          JSON
        </button>
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          Print / PDF
        </button>
      </div>
      <article>
        <small>BriefReady / Requirements brief</small>
        <h1>{name}</h1>
        <p>{title}</p>
        {sections.map(([heading, items]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {!items.length && <p>None</p>}
            {items.map((group, i) => (
              <div className="entry" key={i}>
                {group.map(
                  (line, j) =>
                    line && (
                      <p
                        className={
                          line.startsWith("Confirmed answer") ? "criterion" : ""
                        }
                        key={j}
                      >
                        {line}
                      </p>
                    ),
                )}
              </div>
            ))}
          </section>
        ))}
      </article>
    </>
  );
}
