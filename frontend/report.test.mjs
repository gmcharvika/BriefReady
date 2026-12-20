import assert from "node:assert/strict";
import { adapter as api, populated } from "./test-adapter.mjs";
export async function checkReport(project, read) {
  assert.equal(api.matrixData(api.emptyProject()).rows.length, 0);
  assert.throws(() => api.report(api.emptyProject()));
  let p = populated(project);
  const original = api.serialize(p);
  const legacy = structuredClone(p);
  legacy.schemaVersion = 8;
  delete legacy.report;
  assert.deepEqual(await read(JSON.stringify(legacy)), p);
  const m = api.matrixData(p);
  const [a, b, c] = m.rows;
  assert(!a.covered && b.covered && !c.covered);
  assert.equal(b.criteria.length, 1);
  assert.equal(b.tests.length, 1);
  assert.equal(b.relationships[0].uuid, a.relationships[0].uuid);
  assert.equal(
    b.original.source_excerpt,
    p.initial.requirements[1].source_excerpt,
  );
  assert.equal(api.linkStatus(b.criteria[0]), "Approved");
  assert(api.matrixCSV(m, [b]).includes("Not recorded"));
  assert(api.matrixCSV(m, [b]).includes(b.tests[0].uuid));
  assert.equal(api.serialize(p), original);
  const config = {
    ...api.settings(p),
    title: '=1+1, "Title"',
    author: "<b> & | []",
    version: "0.2",
  };
  p = { ...p, report: config };
  const draft = api.report(p);
  assert.equal(draft.snapshot.revision, p.headRevisionId);
  assert(api.reportCSV(draft.snapshot).includes('\'=1+1, ""Title""'));
  assert(api.markdown(draft.snapshot).includes("    Author"));
  assert.deepEqual(await read(api.serialize(p)), p);
  for (const sections of [[], ["tests", "tests"], ["unknown"]])
    await assert.rejects(
      read(JSON.stringify({ ...p, report: { ...config, sections } })),
    );
  const scoped = api.report({
    ...p,
    report: { ...config, sections: ["tests"] },
  });
  assert(!("brief" in scoped.json));
  assert.equal(scoped.snapshot.sections.length, 1);
  assert(!JSON.stringify(scoped.json).includes("ProjectOnlyMarker"));
  p = { ...p, report: { ...config, approvedOnly: true } };
  assert(!JSON.stringify(api.report(p).json).includes("ProjectOnlyMarker"));
  p = api.decide(p, b.n.apiId, "approved");
  const approved = api.report(p);
  assert(JSON.stringify(approved.json).includes("ProjectOnlyMarker"));
  assert(!JSON.stringify(approved.json).includes(a.n.r.text));
  assert(!JSON.stringify(approved.json).includes("depends on"));
  const pin = api.pin(b.n);
  p = api.createEntity(
    p,
    {
      origin: "suggestion",
      requirements: [pin],
      content: { ...b.criteria[0].content, condition: "DraftOnlyCondition" },
    },
    "Proposed",
  );
  assert(!JSON.stringify(api.report(p).json).includes("DraftOnlyCondition"));
  assert(
    JSON.stringify(api.report({ ...p, report: config }).json).includes(
      "DraftOnlyCondition",
    ),
  );
  p = api.saveProposal(
    p,
    b.n.uuid,
    "wording",
    "New reviewed wording",
    "Review",
  );
  p = api.applyProposal(p, api.proposals(p).at(-1), p.headRevisionId);
  assert(
    api
      .matrixData(p)
      .rows[1].entities.every((e) => api.linkStatus(e) === "Stale"),
  );
  assert(
    !JSON.stringify(api.report({ ...p, report: config }).json).includes(
      "ProjectOnlyMarker",
    ),
  );
  assert.deepEqual(await read(api.serialize(p)), p);
  console.log(
    "PASS: empty matrix, approved scope, linked records, proposal and stale exclusions, escaping, section isolation and v8 migration",
  );
}
