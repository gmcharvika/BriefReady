import type {
  Criterion,
  Project,
  RequirementVersion,
  EntityEdit,
  Pin,
} from "./projectTypes";
import { traceIndex, unfinished, type Entity } from "./trace";
import { timeline } from "./revisions";

export type RecordAC = Entity & { content: Criterion };
export const blankCriterion = (): Criterion => ({
  kind: "criterion",
  condition: "",
  expected: "",
  threshold: null,
  units: null,
  answerIds: [],
});
export const missingCondition = "⟦Describe when this applies⟧";
export { unfinished };
const quantity =
  /\b(?:(?:at least|at most|within|under|over|less than|more than|no more than|no less than|exactly|up to)\s+)?(\d+(?:[.,]\d+)?)\s*(%|(?:ms|milliseconds?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|(?:(?:concurrent|simultaneous|active)\s+)?(?:users?|sessions?|connections?|requests?)|transactions?|[kmgt]?b|fps|rps|tps|s)\b)/gi;

export function generate(
  version: RequirementVersion,
  answerId?: string,
): Criterion {
  const text = version.requirement.text.trim();
  const answer = answerId
    ? version.questions.find(
        (q) => q.id === answerId && q.status === "answered",
      )?.user_answer
    : null;
  if (answerId && !answer)
    throw Error("Select a confirmed answer for this revision.");
  const split = text.match(
    /^((?:when|if|after|before|while|given)\s+[^,]+),\s*(.+)$/is,
  );
  const expected = answer?.trim() || split?.[2] || text;
  const found = Array.from(expected.matchAll(quantity));
  const result = blankCriterion();
  result.answerIds = answerId ? [answerId] : [];
  result.condition = split?.[1] || missingCondition;
  result.expected = expected;
  // Preserve qualifiers and units verbatim. Multiple numbers require manual review.
  if (
    found.length === 1 &&
    expected.match(/\d+(?:[.,]\d+)?/g)?.length === 1 &&
    !/[<>≤≥±−-]\s*\d/.test(expected)
  ) {
    const m = found[0];
    result.threshold = m[0].slice(0, -m[2].length).trim();
    result.units = m[2];
  }
  return result;
}
export function numericTarget(c: Criterion) {
  return (
    !unfinished(c) &&
    (/\d/.test(c.threshold ?? "") || !!c.expected.match(quantity))
  );
}
export function studioData(p: Project) {
  const { heads } = timeline(p.history);
  const active = p.identities.map((i) => {
    const h = heads.get(i.uuid)!;
    return { ...h.version, versionId: h.versionId };
  });
  const records = [...traceIndex(p).entities.values()].filter(
    (e): e is RecordAC =>
      e.content.kind === "criterion" &&
      e.requirements.every((r) => active.some((a) => a.uuid === r.uuid)),
  );
  const lineage = new Map<
    string,
    { origin: EntityEdit["origin"]; revision: number }
  >();
  for (const { change } of p.history) {
    if (change && "content" in change && change.content.kind === "criterion") {
      const previous = lineage.get(change.uuid);
      lineage.set(change.uuid, {
        origin: previous?.origin ?? change.origin,
        revision: (previous?.revision ?? 0) + 1,
      });
    }
  }
  const versions = new Map<string, RequirementVersion>();
  const numbers = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const e of p.history)
    for (const v of e.versions) {
      const n = (counts.get(v.uuid) ?? 0) + 1;
      counts.set(v.uuid, n);
      versions.set(v.uuid + "/" + e.id, v);
      numbers.set(v.uuid + "/" + e.id, n);
    }
  function evidence(ref: Pin) {
    const key = ref.uuid + "/" + ref.versionId;
    return { version: versions.get(key)!, number: numbers.get(key)! };
  }
  function forRequirement(id: string) {
    return records.filter((e) => e.requirements.some((r) => r.uuid === id));
  }
  function targeted(id: string) {
    return forRequirement(id).some(
      (e) => !e.stale && e.review === "approved" && numericTarget(e.content),
    );
  }
  return { active, records, evidence, forRequirement, targeted, lineage };
}
export function approvedCriteria(p: Project) {
  const { records, evidence, lineage } = studioData(p);
  return records
    .filter((e) => !e.stale && e.review === "approved")
    .map((e) => ({
      uuid: e.uuid,
      versionId: e.versionId,
      origin: e.origin,
      initialOrigin: lineage.get(e.uuid)!.origin,
      revision: lineage.get(e.uuid)!.revision,
      content: e.content,
      requirements: e.requirements.map((r) => {
        const { version, number } = evidence(r);
        return {
          ...r,
          displayId: version.displayId,
          revision: number,
          source: version.requirement.source_excerpt,
          answers: version.questions
            .filter((q) => e.content.answerIds.includes(q.id))
            .map((q) => ({ id: q.id, answer: q.user_answer })),
        };
      }),
    }));
}

export function criterionEvents(p: Project) {
  const latest = new Map<string, EntityEdit>();
  const events = new Map<string, { edit: EntityEdit; label: string }>();
  for (const event of p.history) {
    const ch = event.change;
    if (!ch) continue;
    if ("content" in ch) latest.set(ch.uuid, ch);
    const edit = latest.get(ch.uuid);
    if (edit?.content.kind === "criterion")
      events.set(event.id, {
        edit,
        label: "state" in ch ? ch.state : edit.previous ? "edited" : "created",
      });
  }
  return events;
}
