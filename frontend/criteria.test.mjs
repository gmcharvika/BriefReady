import assert from "node:assert/strict";
import { adapter as a, populated } from "./test-adapter.mjs";
export async function checkCriteria({ project, changed, read }) {
  const source = a
    .studioData(changed)
    .active.find((v) => v.questions.some((q) => q.user_answer));
  const ref = { uuid: source.uuid, versionId: source.versionId };
  const question = source.questions.find((q) => q.user_answer);
  const from = (text) =>
    a.generate({ ...source, requirement: { ...source.requirement, text } });
  const generated = from(
    "When a reader searches, results appear within 2 seconds.",
  );
  assert.equal(generated.condition, "When a reader searches");
  assert.equal(generated.expected, "results appear within 2 seconds.");
  assert.equal(generated.threshold, "within 2");
  assert.equal(generated.units, "seconds");
  assert(a.numericTarget(generated));
  assert.equal(from("The portal must be fast.").threshold, null);
  assert.equal(from("Return 5 records in 2 seconds.").threshold, null);
  assert.equal(
    from("The service supports 500 concurrent users.").units,
    "concurrent users",
  );
  assert.equal(from("Reach at least 99.9% uptime.").threshold, "at least 99.9");
  assert.throws(() => a.generate(source, "invalid"));
  const draft = a.generate(source, question.id);
  assert.deepEqual(draft.answerIds, [question.id]);
  assert.equal(draft.expected, question.user_answer);
  assert.equal(draft.threshold, "Within 2");
  assert(a.unfinished(draft));
  const make = (content) =>
    a.createEntity(
      changed,
      { content, origin: "suggestion", requirements: [ref] },
      "Proposed",
    );
  const p = make(draft);
  const uuid = p.history.at(-1).change.uuid;
  const review = (at, state) =>
    a.reviewEntity(
      at,
      { uuid, versionId: a.traceIndex(at).entities.get(uuid).versionId, state },
      "Checked",
    );
  assert.throws(() => review(p, "approved"));
  assert.throws(() => make({ ...draft, answerIds: ["unknown"] }));
  assert.throws(() =>
    make({ ...draft, answerIds: [question.id, question.id] }),
  );
  assert.deepEqual(a.approvedCriteria(review(p, "rejected")), []);
  const edited = a.editEntity(
    p,
    {
      uuid,
      previous: p.headRevisionId,
      content: { ...draft, condition: "When searching" },
      requirements: [ref],
      origin: "user",
    },
    "Set context",
  );
  const approved = review(edited, "approved");
  assert.equal(
    a.approvedCriteria(approved)[0].requirements[0].answers[0].answer,
    question.user_answer,
  );
  assert(a.studioData(approved).targeted(source.uuid));
  assert.equal(
    a.coverage(approved).find((r) => r.uuid === source.uuid).covered,
    false,
  );
  assert.equal(
    approved.identities.find((i) => i.uuid === source.uuid).review,
    "pending",
  );
  assert.deepEqual(await read(a.serialize(approved)), approved);
  const broken = structuredClone(approved);
  broken.history.at(-2).change.content.answerIds = ["missing"];
  await assert.rejects(read(JSON.stringify(broken)));
  const restored = a.restore(approved, project.headRevisionId, source.uuid);
  assert(a.studioData(restored).records[0].stale);
  assert.deepEqual(a.approvedCriteria(restored), []);
  assert.throws(() => review(restored, "approved"));
  const original = populated(project);
  const old = structuredClone(original);
  old.schemaVersion = 6;
  delete old.report;
  await assert.rejects(read(JSON.stringify(old)));
  for (const e of old.history)
    if (e.change?.content?.kind === "impact") delete e.change.content.operation;
  for (const e of old.history)
    if (e.change?.content?.kind === "criterion")
      delete e.change.content.answerIds;
  assert.deepEqual(await read(JSON.stringify(old)), original);
  console.log(
    "PASS: criterion generation, confirmed answer pins, invalid imports, review gates, stale restoration, approved exports, v6 migration and v9 persistence",
  );
}
