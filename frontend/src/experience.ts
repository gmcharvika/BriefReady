import type { Project } from "./projectTypes";
import { matrixData, relationText, linkStatus } from "./matrix";
import { acId, caseId, describeAC } from "./cases";
import { proposals } from "./impact";

export const pages = [
  "Workspace",
  "Requirements",
  "Clarifications",
  "Final brief",
  "Model lab",
  "Project history",
  "Classifier",
  "Quality cockpit",
  "Acceptance criteria",
  "Requirement map",
  "Impact analyzer",
  "Test Case Studio",
  "Traceability matrix",
];
export const groups: [string, number[]][] = [
  ["Define", [0, 1, 2, 7]],
  ["Specify & test", [8, 11, 9, 10]],
  ["Review & deliver", [12, 5, 3]],
  ["Model tools", [6, 4]],
];
export const tips = [
  "Name the project and describe who needs to do what. Edit a sample, answer the guided questions or import a document. Analysis starts only when you choose it.",
  "Select a statement and compare its wording with the source. Marking it reviewed records that you checked it. Approval is a separate decision.",
  "Start with a high-priority question. Edit a suggestion or write your own answer. Decide later keeps it open. Only submitted answers update the brief.",
  "Choose the report audience and sections, then inspect the preview. Save the project separately if you want to keep editing.",
  "Start with the category breakdown. Counts show how much evidence was available. Results on a separate test set describe past model performance.",
  "Select an entry to compare revisions. Restoring creates a new revision that needs review. Your previous versions remain in the timeline.",
  "Enter one statement per line. Try examples and edit the wording to see how predictions change. These predictions stay outside your project.",
  "Select a count to inspect the matching statements. A flag is a prompt to investigate. Dismiss it only if it does not apply to this revision.",
  "Choose one requirement. Describe when it applies and what someone should observe. Use a number only when the source gives one.",
  "Select a card or use the list. If A needs B, create the link from A to B. Confirm links after checking both statements.",
  "Select a requirement and compare a possible change. Follow the highlighted paths before deciding whether to apply new wording.",
  "Choose a criterion, then describe a starting situation, an action and the expected outcome. Approving the design does not run the test.",
  "Follow a row from its source to its test. Select a link to inspect it. On a small screen scroll the table sideways to see more columns.",
];
export const glossary = [
  [
    "Requirement",
    "A specific capability or condition the product must satisfy.",
  ],
  [
    "Functional requirement",
    "What someone can do with the product, such as reserving a book.",
  ],
  [
    "Non-functional requirement",
    "How the product must perform or behave, such as a limit on response time.",
  ],
  [
    "Acceptance criterion",
    "An observable condition that tells you whether a requirement is met.",
  ],
  [
    "Given / When / Then",
    "A test design listing the starting situation, action and expected result.",
  ],
  [
    "Coverage",
    "A requirement has design coverage when it has approved criteria and a current approved test for each. Execution is separate.",
  ],
  [
    "Traceability",
    "Links between a requirement, its source, decisions, criteria and tests.",
  ],
  [
    "Source evidence",
    "Original wording that supports a requirement. Provenance describes where the information came from.",
  ],
  [
    "Revision",
    "A recorded version of a requirement or another project record.",
  ],
  [
    "Stale",
    "An earlier decision or link needs checking because its supporting information changed.",
  ],
  ["Dependency", "If A depends on B, a change to B may affect A."],
  ["Refinement", "A requirement that adds detail to another requirement."],
  [
    "Conflict",
    "Two statements may ask for incompatible outcomes. Check both before resolving the issue.",
  ],
  [
    "Clarification",
    "A question about an open decision. Only submitted answers enter the brief.",
  ],
  [
    "Human approval",
    "A person explicitly accepted this revision. A prediction or suggestion cannot approve it.",
  ],
  [
    "ML and classification",
    "Machine learning predicts a category from wording. The saved classifier can make mistakes.",
  ],
  [
    "Precision and recall",
    "Precision asks how many predictions in a category were right. Recall asks how many actual examples it found.",
  ],
  [
    "F1 and macro F1",
    "F1 balances precision and recall. Macro F1 gives each category equal weight.",
  ],
  [
    "Validation and held-out test",
    "Validation helps compare options. A held-out test uses examples kept separate from that selection.",
  ],
  [
    "API",
    "The service the app contacts for analysis and classification. Saved projects can still be reviewed offline.",
  ],
  [
    "SRS",
    "A software requirements specification describes the agreed scope, requirements and verification plans.",
  ],
  [
    "CSV, Markdown and JSON",
    "CSV is a spreadsheet-friendly table. Markdown is formatted text. JSON stores structured data. Only a BriefReady project file restores the workspace.",
  ],
  [
    "DOCX and PDF",
    "DOCX is an editable Word document. PDF keeps a printable layout.",
  ],
];
export type Destination = { label: string; page: number; target?: string };
export function recommendation(p: Project): Destination {
  if (!p.brief) return { label: "Describe your project", page: 0 };
  const m = matrixData(p);
  const open = m.questions.find(
    ({ q }) => q.status === "open" && p.notes[q.id] !== null,
  );
  if (open)
    return { label: "Resolve " + open.q.id, page: 2, target: "/" + open.q.id };
  const pending = m.rows.find((r) => r.n.review === "pending");
  if (pending)
    return {
      label: "Review " + pending.n.displayId,
      page: 1,
      target: pending.n.apiId,
    };
  const missing = m.rows.find(
    (r) => !r.criteria.some((c) => linkStatus(c) === "Approved"),
  );
  if (missing)
    return {
      label: "Check criteria for " + missing.n.displayId,
      page: 8,
      target: missing.n.uuid,
    };
  const gap = m.rows.find((r) => !r.covered);
  if (gap)
    return {
      label: "Check tests for " + gap.n.displayId,
      page: 11,
      target: gap.n.uuid,
    };
  const deferred = m.questions.find(({ q }) => q.status === "open");
  if (deferred)
    return {
      label: "Revisit " + deferred.q.id,
      page: 2,
      target: "/" + deferred.q.id,
    };
  const review = m.rows.find((r) => r.n.review !== "approved");
  if (review)
    return {
      label: "Check decision on " + review.n.displayId,
      page: 1,
      target: review.n.apiId,
    };
  return { label: "Check your specification", page: 3 };
}
export type Hit = Destination & { kind: string; detail: string };
export function searchIndex(p: Project) {
  const hits: Hit[] = pages.flatMap((label, page) =>
    !p.brief && page > 0 && page < 4
      ? []
      : [
          {
            page,
            label,
            kind: "Page",
            detail: page === 3 ? "SRS · PDF · DOCX · exports" : "",
          },
        ],
  );
  if (p.draft.text || p.draft.name)
    hits.push({
      page: 0,
      kind: "Workspace",
      label: p.draft.name || "Draft",
      detail: p.draft.text,
    });
  if (!p.brief) return hits;
  const m = matrixData(p);
  for (const r of m.rows)
    hits.push({
      page: 1,
      target: r.n.apiId,
      label: r.n.displayId + " · " + r.n.r.text,
      kind: "Requirement",
      detail: [
        r.n.apiId,
        r.original.source_excerpt,
        r.provenance,
        r.n.review,
      ].join(" · "),
    });
  for (const { q } of m.questions)
    hits.push({
      page: 2,
      target: "/" + q.id,
      label: q.id + " · " + q.question,
      kind: "Question",
      detail: [q.status, q.user_answer, p.notes[q.id]]
        .filter(Boolean)
        .join(" · "),
    });
  const refs = (e: { requirements: { uuid: string }[] }) =>
    e.requirements.map((r) => m.graph.byId.get(r.uuid)!.displayId).join(", ");
  for (const c of m.data.records)
    hits.push({
      page: 8,
      target: c.requirements[0].uuid + "/" + c.uuid,
      label: acId(c) + " · " + describeAC(c.content),
      kind: "Criterion",
      detail: refs(c) + " · " + linkStatus(c),
    });
  for (const t of m.data.tests)
    hits.push({
      page: 11,
      target: t.uuid,
      label: caseId(t) + " · " + t.content.when,
      kind: "Test",
      detail: [refs(t), linkStatus(t), t.content.given, t.content.then].join(
        " · ",
      ),
    });
  for (const l of m.graph.links)
    hits.push({
      page: 9,
      target: "node/" + l.requirements[0].uuid + "/" + l.uuid,
      label: relationText(m, l),
      kind: "Link",
      detail: linkStatus(l) + " · " + l.content.rationale,
    });
  for (const s of proposals(p))
    hits.push({
      page: 10,
      target: s.requirements[0].uuid + "/" + s.uuid,
      label: refs(s) + " · " + s.content.proposed,
      kind: "Proposal",
      detail: s.content.rationale,
    });
  for (const event of [...p.history].reverse())
    hits.push({
      page: 5,
      target: event.id,
      label: event.source + " · " + event.reason,
      kind: "History",
      detail: [
        event.at,
        event.id,
        ...event.versions.map((v) => v.displayId + " " + v.requirement.text),
      ].join(" "),
    });
  return hits;
}
