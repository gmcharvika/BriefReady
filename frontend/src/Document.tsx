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
  brief: b,
  name,
  approved,
}: {
  brief: Brief;
  name: string;
  approved: string[];
}) {
  const title = modes[modeOf(b)] + " · " + b.brief_id;
  const sections: [string, string[][]][] = [
    [
      "Project overview",
      [
        [b.original_description],
        [
          b.simulation_notice ||
            "Gemini extraction with independent ML classification.",
          b.model_disclaimer,
        ],
      ],
    ],
    ...["Functional requirements", "Non-functional requirements"].map(
      (heading, i): [string, string[][]] => [
        heading,
        b.requirements
          .filter((r) => (r.effective_category === "F") === (i === 0))
          .map((r) => [
            r.id + " · " + r.effective_category_name,
            r.text,
            "Source · " + r.source_excerpt,
            "ML " +
              r.ml_prediction.predicted_label +
              " / " +
              (r.demo_suggested_category
                ? "Demo " + r.demo_suggested_category
                : r.gemini_suggested_category
                  ? "Gemini " + r.gemini_suggested_category
                  : "No suggestion") +
              " · " +
              comparison(r),
            "Backend status · " +
              r.status.replaceAll("_", " ") +
              (r.needs_review ? " · Needs review" : "") +
              " · " +
              (approved.includes(r.id)
                ? "Human approved (session)"
                : "No human approval"),
            r.review_reason || "",
          ]),
      ],
    ),
    [
      "Confirmed answers",
      b.confirmed_answers.map((a) => [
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
        c.requirement_id + " → " + c.corrected_category,
        c.reason || "",
      ]),
    ],
    [
      "Unresolved questions",
      b.clarification_questions
        .filter((q) => q.status === "open")
        .map((q) => [
          q.id + " · " + q.related_requirement_ids.join(", "),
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
                { projectName: name, sessionApprovals: approved, brief: b },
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
                {group.map((line, j) => line && <p key={j}>{line}</p>)}
              </div>
            ))}
          </section>
        ))}
      </article>
    </>
  );
}
