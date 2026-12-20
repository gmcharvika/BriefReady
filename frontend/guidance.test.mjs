import assert from "node:assert/strict";
import { adapter } from "./test-adapter.mjs";

export async function checkAdvice(project, changed, read) {
  const { guidance, incomplete, serialize, quality } = adapter;
  assert.deepEqual(guidance(adapter.emptyProject()), []);
  const baseline = serialize(project);
  const initial = guidance(project);
  assert.deepEqual(initial, guidance(project));
  assert.equal(serialize(project), baseline);
  assert(initial.every((item) => incomplete(item.suggestion)));
  assert(!incomplete("Within 1 second"));
  const notes = Object.fromEntries(
    initial.map(({ q, suggestion }, i) => [q.id, i ? null : suggestion]),
  );
  const draft = { ...project, notes };
  assert.deepEqual(await read(serialize(draft)), draft);
  assert.deepEqual(guidance(draft), initial);
  assert(guidance(changed).some(({ q }) => q.status === "answered"));
  const [a, b] = project.brief.requirements.map((r) => r.id);
  const base = {
    ...initial[0].q,
    question: "Which outcome?",
    related_gap_ids: [],
    related_requirement_ids: [],
  };
  const gap = {
    ...project.brief.gaps[0],
    id: "G1",
    kind: "missing_info",
    description: "Context",
    severity: "low",
    related_requirement_ids: [],
  };
  const find = (question, g = gap, p = project) =>
    guidance({
      ...p,
      brief: {
        ...p.brief,
        gaps: [g],
        clarification_questions: [{ ...base, ...question }],
      },
    })[0];
  assert.equal(find({}).priority, "Low");
  for (const [severity, level] of [
    ["low", "Low"],
    ["medium", "Medium"],
    ["high", "High"],
  ]) {
    const item = find({ related_gap_ids: ["G1"] }, { ...gap, severity });
    assert.equal(item.priority, level);
    if (level !== "Low") assert.match(item.why, /G1/);
  }
  const conflict = find(
    { related_gap_ids: ["G1"] },
    { ...gap, kind: "contradiction" },
  );
  assert.equal(conflict.priority, "High");
  assert.match(conflict.suggestion, /chosen rule/);
  const shared = find(
    { related_requirement_ids: [a], related_gap_ids: ["G1"] },
    { ...gap, related_requirement_ids: [a, b] },
  );
  assert.equal(shared.priority, "Medium");
  assert.equal(shared.related.length, 2);
  assert.match(shared.why, /Shared by 2/);
  const speed = find({ related_requirement_ids: [b] });
  assert.match(speed.suggestion, /time and unit/);
  assert.equal(speed.priority, "Medium");
  const row = quality(project).rows.find((x) => x.r.id === b);
  const muted = { ...project, dismissals: row.findings.map((f) => f.record) };
  assert.equal(
    find({ related_requirement_ids: [b] }, gap, muted).priority,
    "Low",
  );
  assert.match(
    find({ question: "Who can access medical records?" }).suggestion,
    /role/,
  );
  assert.match(find({ question: "What uptime?" }).suggestion, /percentage/);
  const sorted = guidance({
    ...project,
    brief: {
      ...project.brief,
      gaps: [{ ...gap, severity: "high" }],
      clarification_questions: [
        base,
        { ...base, id: "medium", related_requirement_ids: [a, b] },
        { ...base, id: "high", related_gap_ids: ["G1"] },
      ],
    },
  });
  assert.deepEqual(
    sorted.map((x) => x.priority),
    ["High", "Medium", "Low"],
  );
  console.log(
    "PASS: local suggestions, gap severity, shared and indirect links, active and dismissed findings, priority order, revisions and draft round trip",
  );
}
