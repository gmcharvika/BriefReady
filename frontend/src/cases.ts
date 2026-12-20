import { studioData, unfinished, type RecordAC } from "./criteria";
import { coverage, traceIndex, type Entity } from "./trace";
import { createEntity, editEntity } from "./project";
import { safeCell } from "./classification";
import type { Project, Pin, TestCase, Criterion } from "./projectTypes";

export type Case = Entity & { content: TestCase };
export const fields = ["given", "when", "then"] as const;
export const pin = ({ uuid, versionId }: Pin) => ({ uuid, versionId });
export const caseId = (e: Pin) => "TC-" + e.uuid.slice(0, 8);
export const acId = (e: Pin) => "AC-" + e.uuid.slice(0, 8);
export const state = (e: Case) => (e.stale ? "stale" : e.review);
export function suggestCase(c: Criterion, requirement: string) {
  if (unfinished(c)) return;
  const negative =
    /\b(invalid|unauthori[sz]ed|denied|reject(?:s|ed)?|forbidden|missing|expired|must not|cannot|fails?|incorrect)\b/i.test(
      c.condition + " " + c.expected,
    );
  const edge =
    /\b(exactly|at the (?:limit|maximum|minimum)|empty|zero|first|last)\b/i.test(
      c.condition,
    );
  const target = [c.threshold, c.units].filter(Boolean).join(" ");
  const then =
    c.expected +
    (target && !c.expected.includes(target) ? " (Target: " + target + ")" : "");
  const action = c.condition.match(/^when\s+(.+)/is);
  const steps = {
    given: action ? "Requirement under test: " + requirement : c.condition,
    when: action?.[1] ?? "Exercise the requirement: " + requirement,
    then,
  };
  if (fields.some((k) => steps[k].length > 2000)) return;
  return {
    label: edge ? "Edge case" : negative ? "Negative" : "Positive",
    steps,
  };
}
export function caseData(p: Project) {
  const data = studioData(p);
  const tests = [...traceIndex(p).entities.values()].filter(
    (e): e is Case =>
      e.content.kind === "test" &&
      e.requirements.every((r) => data.active.some((a) => a.uuid === r.uuid)),
  );
  const history = new Map<string, Criterion>();
  const origins = new Map<string, Case["origin"]>();
  const revisions = new Map<string, number>();
  for (const event of p.history) {
    const e = event.change;
    if (e && "content" in e) {
      if (e.content.kind === "criterion") history.set(event.id, e.content);
      if (e.content.kind === "test" && !e.previous)
        origins.set(e.uuid, e.origin);
      if (e.content.kind === "test")
        revisions.set(e.uuid, (revisions.get(e.uuid) ?? 0) + 1);
    }
  }
  const available = data.records.filter(
    (c) => !c.stale && c.review !== "rejected",
  );
  return {
    ...data,
    origins,
    tests,
    available,
    history,
    revisions,
    rows: coverage(p),
  };
}
export type CaseData = ReturnType<typeof caseData>;
export function describeAC(c: Criterion) {
  return [c.condition, c.expected, c.threshold, c.units]
    .filter(Boolean)
    .join(" · ");
}
export function saveCase(
  p: Project,
  old: Case | undefined,
  steps: Pick<TestCase, "given" | "when" | "then">,
  requirements: Pin[],
  criteria: RecordAC[],
  suggestion: boolean,
) {
  if (fields.some((k) => !steps[k].trim() || steps[k].length > 2000))
    throw Error("Complete all three steps using up to 2,000 characters each.");
  const shared = (c: RecordAC, r: Pin) =>
    c.requirements.some(
      (a) => a.uuid === r.uuid && a.versionId === r.versionId,
    );
  if (
    !requirements.length ||
    !criteria.length ||
    criteria.length > 100 ||
    criteria.some((c) => !requirements.some((r) => shared(c, r))) ||
    requirements.some((r) => !criteria.some((c) => shared(c, r)))
  )
    throw Error(
      "Choose a current criterion for each selected requirement. Every criterion must match a selection.",
    );
  const content: TestCase = {
    kind: "test",
    given: steps.given.trim(),
    when: steps.when.trim(),
    then: steps.then.trim(),
    criteria: criteria.map(pin),
  };
  const value = {
    origin: suggestion ? ("suggestion" as const) : ("user" as const),
    content,
    requirements: requirements.map(pin),
  };
  return old
    ? editEntity(
        p,
        { ...value, uuid: old.uuid, previous: old.versionId },
        "Revised test steps and links for review.",
      )
    : createEntity(
        p,
        value,
        suggestion
          ? "Saved a suggested scenario for review."
          : "Created a custom test for review.",
      );
}
export function exportCases(
  data: CaseData,
  list: Case[],
  format: "csv" | "md",
) {
  const titles = [
    "Test",
    "ID",
    "Revision",
    "Version ID",
    "Initial origin",
    "Revision origin",
    "Review",
    "Stale",
    "Execution on revision",
    "Requirements",
    "Criteria",
    "Given",
    "When",
    "Then",
  ];
  const rows = list.map((e) => [
    caseId(e),
    e.uuid,
    String(data.revisions.get(e.uuid)),
    e.versionId,
    data.origins.get(e.uuid)!,
    e.origin,
    e.review,
    e.stale ? "Yes" : "No",
    e.result?.outcome ?? "Not recorded",
    e.requirements
      .map(
        (r) =>
          data.evidence(r).version.displayId + " " + r.uuid + "@" + r.versionId,
      )
      .join("; "),
    e.content.criteria.map((r) => r.uuid + "@" + r.versionId).join("; "),
    ...fields.map((k) => e.content[k]),
  ]);
  if (format === "csv")
    return [titles, ...rows]
      .map((row) =>
        row.map((x) => '"' + safeCell(x).replaceAll('"', '""') + '"').join(","),
      )
      .join("\r\n");
  // Indented code blocks keep every line literal, including HTML, pipes and fences.
  return (
    "# Test cases\n\nApproval records design review only. Execution is recorded separately.\n\n" +
    rows
      .map(
        (row) =>
          "## " +
          row[0] +
          "\n\n" +
          row
            .slice(1)
            .map(
              (value, i) =>
                "**" +
                titles[i + 1] +
                "**\n\n" +
                value
                  .split(/\r\n?|\n/)
                  .map((line) => "    " + line)
                  .join("\n"),
            )
            .join("\n\n"),
      )
      .join("\n\n")
  );
}
