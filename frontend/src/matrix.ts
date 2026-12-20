import { caseData, caseId, acId, describeAC } from "./cases";
import { graphData, types } from "./graph";
import type { Project, VerifiedRequirement } from "./projectTypes";
import type { Entity } from "./trace";
import { safeCell } from "./classification";

export function csvText(rows: string[][]) {
  return rows
    .map((row) =>
      row.map((v) => '"' + safeCell(v).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
}
export function classification(r: VerifiedRequirement) {
  return [
    r.effective_category_name,
    "ML " + r.ml_prediction.predicted_name,
    r.demo_suggested_category
      ? "Demo " + r.demo_suggested_category
      : r.gemini_suggested_category
        ? "Gemini " + r.gemini_suggested_category
        : "No second suggestion",
    r.user_corrected_category
      ? "Human correction " + r.user_corrected_category
      : r.demo_suggested_category
        ? r.demo_suggested_category === r.ml_prediction.predicted_label
          ? "Demo match"
          : "Demo disagreement"
        : r.agreement_status.replaceAll("_", " "),
  ].join(" · ");
}
export const linkStatus = (e: Entity) =>
  e.stale
    ? "Stale"
    : e.review === "approved"
      ? "Approved"
      : e.review === "rejected"
        ? "Rejected"
        : e.review === "reviewed"
          ? "Proposed (reviewed)"
          : "Proposed";
export function matrixData(p: Project) {
  const data = caseData(p),
    graph = graphData(p);
  const b = p.brief;
  const edited = new Set(
    p.history
      .filter((e) => e.source === "application")
      .flatMap((e) => e.versions.map((v) => v.uuid)),
  );
  const questions = (b?.clarification_questions ?? []).map((q) => ({
    q,
    ids: new Set([
      ...q.related_requirement_ids,
      ...[...b!.gaps, ...p.resolvedGaps]
        .filter((g) => q.related_gap_ids.includes(g.id))
        .flatMap((g) => g.related_requirement_ids),
    ]),
  }));
  const rows = graph.nodes.map((n) => {
    const criteria = data.forRequirement(n.uuid);
    const tests = data.tests.filter((t) =>
      t.requirements.some((r) => r.uuid === n.uuid),
    );
    const relationships = graph.incident.get(n.uuid)!;
    const linked = questions
      .filter((item) => item.ids.has(n.apiId))
      .map((item) => item.q);
    const original =
      [...(p.initial?.requirements ?? []), ...p.addedOriginals].find(
        (r) => r.id === n.apiId,
      ) ?? n.r;
    const provenance =
      classification(n.r) +
      (edited.has(n.uuid)
        ? " · Manual wording history, check earlier labels"
        : "");
    const entities = [...criteria, ...tests, ...relationships];
    return {
      n,
      criteria,
      tests,
      relationships,
      linked,
      original,
      manualWordingHistory: edited.has(n.uuid),
      provenance,
      entities,
      covered: data.rows.find((row) => row.uuid === n.uuid)!.covered,
      revision:
        graph.revision(n) +
        (n.apiId !== n.displayId ? " (source " + n.apiId + ")" : ""),
    };
  });
  return { rows, data, graph, questions };
}
export type Matrix = ReturnType<typeof matrixData>;
export type Row = Matrix["rows"][number];
export function relationText(m: Matrix, e: Matrix["graph"]["links"][number]) {
  return (
    m.graph.revision(e.requirements[0]) +
    " " +
    types[e.content.relation].label.toLowerCase() +
    " " +
    m.graph.revision(e.requirements[1])
  );
}
export function cells(m: Matrix, r: Row) {
  const label = (e: Entity) =>
    linkStatus(e) + " / " + e.origin + " / " + e.uuid + "@" + e.versionId;
  return [
    r.revision,
    r.n.uuid,
    r.n.versionId,
    r.n.r.text,
    r.original.source_excerpt || "Missing",
    r.provenance,
    r.n.review,
    r.linked
      .map((q) =>
        [q.id, q.question, q.status, q.user_answer].filter(Boolean).join(" · "),
      )
      .join("\n") || "None linked",
    r.criteria
      .map((e) => acId(e) + " " + label(e) + " " + describeAC(e.content))
      .join("\n") || "Missing",
    r.tests
      .map(
        (e) =>
          caseId(e) +
          " " +
          label(e) +
          " " +
          e.content.criteria.map(acId).join(", ") +
          " · " +
          e.content.when +
          " · Execution: " +
          (e.result?.outcome ?? "Not recorded"),
      )
      .join("\n") || "Missing",
    r.relationships
      .map((e) => relationText(m, e) + " " + label(e))
      .join("\n") || "None linked",
    r.covered ? "Covered" : "Not covered",
  ];
}
export function matrixCSV(m: Matrix, rows: Row[]) {
  return csvText([
    [
      "Requirement",
      "Stable ID",
      "Revision ID",
      "Wording",
      "Original excerpt",
      "Classification",
      "Human review",
      "Questions and answers",
      "Criteria",
      "Test designs",
      "Relationships",
      "Design coverage",
    ],
    ...rows.map((r) => cells(m, r)),
  ]);
}
