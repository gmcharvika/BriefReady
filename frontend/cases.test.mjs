import assert from "node:assert/strict";
import { adapter as api, populated } from "./test-adapter.mjs";
export async function checkCases(project, read) {
  let p = populated(project);
  const data = () => api.caseData(p),
    last = () => data().tests.at(-1);
  const [a, b] = data().active;
  const [c] = data().available;
  const generate = (condition, expected = "Saved") =>
    api.suggestCase(
      { ...c.content, condition, expected, threshold: null, units: null },
      b.requirement.text,
    );
  assert.equal(generate("When a librarian saves").label, "Positive");
  assert.equal(
    generate("When a librarian saves").steps.when,
    "a librarian saves",
  );
  assert.equal(
    generate("When credentials are invalid", "Access denied").label,
    "Negative",
  );
  assert.equal(generate("Exactly 5 items").label, "Edge case");
  assert.equal(generate("Exactly 5 items").steps.then, "Saved");
  assert.equal(generate(api.missingCondition), undefined);
  assert.equal(
    api.suggestCase(c.content, b.requirement.text).steps.then,
    "Timely response (Target: 2 s)",
  );
  const review = (e, state) => {
    p = api.reviewEntity(p, { ...api.pin(e), state }, "Review");
  };
  const steps = {
    given: "=SUM(1,2)",
    when: 'Choose "open", then\nclose',
    then: "<img src=x>\n\n# heading | [click](file)\n~~~",
  };
  assert.throws(() => api.saveCase(p, undefined, steps, [a], [c], false));
  assert.throws(() => api.saveCase(p, undefined, steps, [b], [], false));
  assert.throws(() =>
    api.saveCase(p, undefined, { ...steps, then: " " }, [b], [c], false),
  );
  const prior = last();
  p = api.recordTestResult(p, {
    ...api.pin(prior),
    outcome: "blocked",
    evidence: "Fixture unavailable",
  });
  assert.equal(last().result.outcome, "blocked");
  p = api.saveCase(p, last(), steps, [b], [c], false);
  assert.equal(last().uuid, prior.uuid);
  assert.equal(data().origins.get(last().uuid), "suggestion");
  assert.equal(last().origin, "user");
  assert.equal(last().result, undefined);
  assert.equal(last().review, "pending");
  assert(!data().rows[1].covered);
  const csv = api.exportCases(data(), [last()], "csv");
  assert(csv.includes("'=SUM(1,2)"));
  assert(csv.includes('Choose ""open"", then\nclose'));
  const md = api.exportCases(data(), [last()], "md");
  assert(md.includes("    <img src=x>"));
  assert(!md.includes("\n# heading"));
  assert(md.includes("Not recorded"));
  review(last(), "approved");
  assert(data().rows[1].covered);
  assert(!last().result);
  assert.equal(p.identities[1].review, "pending");
  const before = p;
  const changed = {
    uuid: c.uuid,
    previous: c.versionId,
    origin: "user",
    requirements: c.requirements,
    content: { ...c.content, condition: "New context" },
  };
  p = api.editEntity(p, changed, "Updated context");
  assert(last().stale);
  assert(!data().rows[1].covered);
  assert.throws(() => review(last(), "approved"));
  assert.throws(() => api.saveCase(p, last(), steps, [b], [c], false));
  p = api.saveCase(p, last(), steps, [b], data().available, false);
  assert(!last().stale);
  assert.throws(() => review(last(), "approved"));
  review(data().available[0], "approved");
  review(last(), "approved");
  assert(data().rows[1].covered);
  assert.deepEqual(await read(api.serialize(p)), p);
  const migrated = structuredClone(before);
  migrated.schemaVersion = 7;
  delete migrated.report;
  for (const e of migrated.history)
    if (e.change?.content) delete e.change.content.operation;
  assert.deepEqual(await read(JSON.stringify(migrated)), before);
  p = api.saveCase(p, undefined, steps, [b], data().available, true);
  assert.equal(last().origin, "suggestion");
  review(last(), "rejected");
  assert(data().rows[1].covered);
  const scenario = api.saveProposal(
    p,
    b.uuid,
    "wording",
    "Search by author.",
    "New search",
  );
  assert(
    api
      .impactReport(scenario, b.uuid)
      .evidence.some((x) => x.entity.uuid === prior.uuid),
  );
  p = api.applyProposal(
    scenario,
    api.proposals(scenario).at(-1),
    scenario.headRevisionId,
  );
  assert(data().tests.every((t) => t.stale));
  assert(!data().rows[1].covered);
  assert.deepEqual(await read(api.serialize(p)), p);
  console.log(
    "PASS: positive, negative and edge suggestions, test revision and result isolation, review gates, stale repair, export escaping, coverage, impact and v7 migration",
  );
}
