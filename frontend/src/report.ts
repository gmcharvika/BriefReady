import type { Project, ReportSettings, DiscoveryAnswer } from "./projectTypes";
import {
  matrixData,
  relationText,
  linkStatus,
  csvText,
  type Matrix,
} from "./matrix";
import { acId, caseId } from "./cases";
import { approvedCriteria } from "./criteria";
import { traceEvents, type Entity } from "./trace";

export type SectionKey = ReportSettings["sections"][number];
export const headings: Record<SectionKey, string> = {
  context: "Scope, stakeholders and constraints",
  functional: "Functional requirements",
  quality: "Non-functional requirements",
  criteria: "Acceptance criteria",
  tests: "Test cases",
  matrix: "Traceability matrix",
  answers: "Answer history",
  corrections: "User corrections",
  questions: "Unresolved questions",
  gaps: "Open gaps",
  history: "Revision history",
};
export const keys = Object.keys(headings) as SectionKey[];
export function settings(p: Project): ReportSettings {
  return (
    p.report ?? {
      title: "",
      author: "",
      version: "",
      approvedOnly: false,
      sections: keys,
    }
  );
}
const answer = (a?: DiscoveryAnswer) =>
  (a && [...a.selected, a.custom.trim()].filter(Boolean).join(", ")) ||
  "Not recorded separately";
export function report(p: Project, m: Matrix = matrixData(p)) {
  const b = p.brief;
  if (!b) throw Error("Analyze a brief before preparing a specification.");
  const config = settings(p),
    only = config.approvedOnly;
  const rows = m.rows.filter((r) => !only || r.n.review === "approved");
  const ids = new Set(rows.map((r) => r.n.uuid)),
    apiIds = new Set(rows.map((r) => r.n.apiId));
  const display = (id: string) => m.graph.byId.get(id)!.displayId;
  const name = (api: string) =>
    rows.find((r) => r.n.apiId === api)?.n.displayId ?? api;
  const eligible = (e: Entity) =>
    !e.stale &&
    e.review !== "rejected" &&
    (!only || e.review === "approved") &&
    e.requirements.every((r) => ids.has(r.uuid));
  const criteria = m.data.records.filter(eligible);
  const ac = new Set(criteria.map((c) => c.uuid));
  const tests = m.data.tests.filter(
    (t) => eligible(t) && t.content.criteria.every((c) => ac.has(c.uuid)),
  );
  const tc = new Set(tests.map((t) => t.uuid));
  const links = m.graph.links.filter(eligible);
  const allowedQuestions = m.questions.filter(
    ({ ids }) =>
      !only || (ids.size > 0 && [...ids].every((id) => apiIds.has(id))),
  );
  const questions = new Set(allowedQuestions.map((x) => x.q.id));
  const events = p.history.slice(
    p.history.reduce(
      (start, e, i) =>
        e.source === "analysis" || e.source === "import" ? i : start,
      0,
    ),
  );
  const intake = events[0]?.intake;
  const guided = intake?.method === "guided" && !only ? intake.answers : null;
  const countOpen = b.clarification_questions.filter(
    (q) => q.status === "open",
  ).length;
  const missing = rows.filter((r) => !r.original.source_excerpt.trim()).length;
  const uncovered = rows.filter(
    (r) =>
      !r.covered ||
      r.criteria.some(
        (c) =>
          linkStatus(c) === "Approved" &&
          (!ac.has(c.uuid) ||
            !r.tests.some(
              (t) =>
                tc.has(t.uuid) &&
                linkStatus(t) === "Approved" &&
                t.content.criteria.some((a) => a.uuid === c.uuid),
            )),
      ),
  ).length;
  const changes = traceEvents(p);
  const included = new Set(
    [...criteria, ...tests, ...links].map((e) => e.uuid),
  );
  const omitted = keys.filter((k) => !config.sections.includes(k));
  const title =
    config.title.trim() ||
    p.name.trim() ||
    "Software requirements specification";
  const cover = [
    "Software requirements specification",
    title,
    "Author · " + (config.author.trim() || "Not provided"),
    "Version · " + (config.version.trim() || "Not provided"),
    only
      ? "Approved content · current approved requirements and designs only"
      : "Draft · includes unapproved requirements and proposed designs",
    "Project revision · " + p.headRevisionId,
    "Source · " + b.mode.replaceAll("_", " ") + " / " + b.brief_id,
    "Project-wide · " +
      countOpen +
      " unresolved questions · " +
      b.gaps.length +
      " open gaps · " +
      m.rows.filter((r) => r.n.review !== "approved").length +
      " requirements awaiting approval",
    "Selected scope · " +
      rows.length +
      " requirements · " +
      missing +
      " missing source excerpts · " +
      uncovered +
      " without complete design coverage",
    "Excluded by status or linked scope · " +
      (m.rows.length - rows.length) +
      " requirements · " +
      (m.data.records.length - criteria.length) +
      " criteria · " +
      (m.data.tests.length - tests.length) +
      " tests · " +
      (m.graph.links.length - links.length) +
      " relationships",
    "Stale and rejected designs and links are excluded. Coverage and approval do not indicate successful execution.",
    ...(only
      ? [
          "Source excerpts, clarifications and review metadata are context only. Unapproved project narrative, general questions and unlinked gaps are withheld.",
        ]
      : []),
    "Omitted sections · " +
      (omitted.map((k) => headings[k]).join(", ") || "None"),
  ];
  const records = rows.map(({ n, original, linked, manualWordingHistory }) => ({
    ...(manualWordingHistory ? { manualWordingHistory } : {}),
    id: n.apiId,
    displayId: n.displayId,
    original,
    current: n.r,
    reviewed: n.review !== "pending",
    approved: n.review === "approved",
    links: linked
      .filter((q) => questions.has(q.id))
      .map((q) => ({
        id: q.id,
        question: q.question,
        status: q.status,
        answer: q.user_answer,
        history: b.confirmed_answers
          .filter((a) => a.question_id === q.id)
          .map((a) => a.answer),
      })),
  }));
  const requirementGroups = (functional: boolean) =>
    rows.flatMap(({ n, revision, original, provenance, linked }) =>
      (n.r.effective_category === "F") !== functional
        ? []
        : [
            [
              revision + " · " + n.review,
              n.r.text,
              "Original source · " + (original.source_excerpt || "Missing"),
              provenance,
              ...(!only && original.text !== n.r.text
                ? ["Initial wording · " + original.text]
                : []),
              ...(config.sections.includes("answers")
                ? linked
                    .filter((q) => q.user_answer && questions.has(q.id))
                    .map(
                      (q) =>
                        "Confirmed answer · " + q.id + " · " + q.user_answer,
                    )
                : []),
            ],
          ],
    );
  const groups: Record<SectionKey, string[][]> = {
    context: [
      [
        "Scope",
        only
          ? "Limited to approved requirements listed in this report."
          : b.original_description,
      ],
      [
        "Stakeholders · intended users",
        only ? "Withheld in approved mode" : answer(guided?.users),
      ],
      [
        "Constraints",
        only ? "Withheld in approved mode" : answer(guided?.constraints),
      ],
      ["Classification", b.model_disclaimer],
    ],
    functional: requirementGroups(true),
    quality: requirementGroups(false),
    criteria: criteria.map((c) => [
      acId(c) + " · " + linkStatus(c) + " · " + c.origin,
      c.requirements.map(m.graph.revision).join(", "),
      "Condition: " + c.content.condition,
      "Expected result: " + c.content.expected,
      ...(c.content.threshold
        ? [
            "Target: " +
              [c.content.threshold, c.content.units].filter(Boolean).join(" "),
          ]
        : []),
      ...c.content.answerIds
        .filter((q) => questions.has(q))
        .map((id) => "Evidence · " + id),
    ]),
    tests: tests.map((t) => [
      caseId(t) + " · " + linkStatus(t) + " · " + t.origin,
      t.requirements.map(m.graph.revision).join(", ") +
        " / " +
        t.content.criteria.map(acId).join(", "),
      "Given " + t.content.given,
      "When " + t.content.when,
      "Then " + t.content.then,
      "Execution on this revision · " + (t.result?.outcome ?? "Not recorded"),
    ]),
    matrix: rows.map((r) => [
      r.revision + " · " + r.n.review,
      [
        r.original.source_excerpt || "Missing source",
        r.provenance,
        ...r.linked
          .filter((q) => questions.has(q.id))
          .map((q) => q.id + " " + q.status),
      ].join(" · "),
      r.criteria
        .filter((c) => ac.has(c.uuid))
        .map((c) => acId(c) + " " + linkStatus(c))
        .join(", ") || "None included",
      r.tests
        .filter((t) => tc.has(t.uuid))
        .map(
          (t) =>
            caseId(t) +
            " " +
            linkStatus(t) +
            " / " +
            t.content.criteria.map(acId).join(", "),
        )
        .join("; ") || "None included",
      r.relationships
        .filter(eligible)
        .map((l) => relationText(m, l) + " " + linkStatus(l))
        .join("; ") || "None included",
    ]),
    answers: b.confirmed_answers
      .filter((a) => questions.has(a.question_id))
      .map((a, i, all) => [
        (all.slice(i + 1).some((x) => x.question_id === a.question_id)
          ? "Previous"
          : "Current") +
          " · " +
          a.question_id,
        b.clarification_questions.find((q) => q.id === a.question_id)!.question,
        a.answer,
      ]),
    corrections: b.user_corrections
      .filter((c) => apiIds.has(c.requirement_id))
      .map((c) => [
        name(c.requirement_id) + " · " + c.corrected_category,
        c.reason || "No reason recorded",
      ]),
    questions: allowedQuestions
      .filter((x) => x.q.status === "open")
      .map(({ q, ids }) => [
        q.id + " · " + [...ids].map(name).join(", "),
        q.question,
        q.reason,
      ]),
    gaps: b.gaps
      .filter(
        (g) =>
          !only ||
          (g.related_requirement_ids.length > 0 &&
            g.related_requirement_ids.every((id) => apiIds.has(id))),
      )
      .map((g) => [g.id + " · " + g.severity, g.description]),
    history: events.flatMap((e) => {
      const change = changes.get(e.id);
      const record =
        change && (!only || included.has(change.edit.uuid))
          ? change
          : undefined;
      const affected = [
        ...new Set(
          [...e.versions, ...e.decisions, ...(record?.edit.requirements ?? [])]
            .map((x) => x.uuid)
            .filter((id) => ids.has(id)),
        ),
      ];
      if (only && !affected.length) return [];
      return [
        [
          (e.at ?? "Date unavailable") + " · " + e.source,
          ...(record
            ? [
                record.edit.content.kind +
                  " " +
                  record.edit.uuid.slice(0, 8) +
                  " / " +
                  record.label,
              ]
            : []),
          affected
            .map((id) => {
              const decision = e.decisions.find((d) => d.uuid === id);
              return (
                display(id) + (decision ? " (" + decision.state + ")" : "")
              );
            })
            .join(", ") || "Project record",
          "Revision " + e.id,
        ],
      ];
    }),
  };
  const sections = keys
    .filter((k) => config.sections.includes(k))
    .map((key) => ({
      key,
      heading: headings[key],
      groups: groups[key],
      columns:
        key === "matrix"
          ? [
              "Requirement",
              "Source and decisions",
              "Criteria",
              "Tests",
              "Links",
            ]
          : [],
    }));
  const snapshot = {
    revision: p.headRevisionId,
    title,
    author: config.author.trim(),
    version: config.version.trim(),
    approvedOnly: only,
    cover,
    sections,
  };
  // Preserve the original complete draft JSON contract only for the full layout.
  const json =
    !only && !omitted.length
      ? {
          ...snapshot,
          projectName: p.name,
          brief: b,
          sessionApprovals: records.filter((r) => r.approved).map((r) => r.id),
          requirementRecords: records,
          approvedAcceptanceCriteria: approvedCriteria(p),
        }
      : snapshot;
  return { snapshot, json, readiness: { selected: rows.length, missing, uncovered } };
}
export type Snapshot = ReturnType<typeof report>["snapshot"];
export function reportCSV(s: Snapshot) {
  return csvText([
    ["Section", "Entry", "Field", "Text"],
    ...s.cover.map((v, i) => ["Cover", "1", String(i + 1), v]),
    ...s.sections.flatMap((section) =>
      (section.groups.length ? section.groups : [["None included"]]).flatMap(
        (group, i) =>
          group.map((v, j) => [
            section.heading,
            String(i + 1),
            section.columns[j] ?? String(j + 1),
            v,
          ]),
      ),
    ),
  ]);
}
export function markdown(s: Snapshot) {
  const literal = (text: string) =>
    text
      .split(/\r\n?|\n/)
      .map((line) => "    " + line)
      .join("\n");
  return [
    "# Software requirements specification",
    literal(s.cover.slice(1).join("\n")),
    ...s.sections.flatMap((section) => [
      "## " + section.heading,
      ...(section.groups.length
        ? section.groups.map(
            (group, i) =>
              "### " +
              (i + 1) +
              "\n\n" +
              literal(
                group
                  .map((v, j) =>
                    section.columns.length ? section.columns[j] + ": " + v : v,
                  )
                  .join("\n"),
              ),
          )
        : ["None included"]),
    ]),
  ].join("\n\n");
}
